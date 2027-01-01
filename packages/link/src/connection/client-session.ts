import {
  type Ephemeral,
  type PcMessage,
  type PhoneRequest,
  phoneRequestSchema,
  type ProtocolVersion,
  type RoomEvent,
  type Snapshot,
} from '@tethercat/protocol';
import { z } from 'zod';
import type { Clock } from '../clock.js';
import type { LinkLog } from '../log.js';
import { decodeMessage, encodeMessage } from '../message-codec.js';
import { EphemeralBatch } from './ephemeral-batch.js';
import type { PcLinkHandler } from './pc-link-handler.js';
import { failure, type RequestExecutor } from './request-executor.js';
import { snapshotForPeer } from './snapshot-for-peer.js';
import { t } from '../messages/index.js';

const EVENTS_PER_READ = 200;
/** 조각 하나의 크기입니다. 큰 파일을 보내는 동안에도 채팅이 사이사이 전달됩니다. */
export const BLOB_CHUNK_BYTES = 192 * 1024;

interface ClientSessionOptions {
  deviceId: string;
  /** 받는 쪽의 규격 버전입니다. */
  version: ProtocolVersion;
  /** 인코딩한 메시지를 화면에 보냅니다. */
  send: (bytes: Uint8Array) => void;
  clock: Clock;
  log: LinkLog;
  handler: PcLinkHandler;
  executor: RequestExecutor;
}

/** 폰이나 PC 화면 하나의 동기화 상태와 요청을 맡습니다. */
export class ClientSession {
  readonly deviceId: string;
  readonly #options: ClientSessionOptions;
  readonly #ephemeral: EphemeralBatch;
  /** 방마다 폰에 보낸 마지막 순번입니다. 동기화가 끝나기 전에는 `undefined`입니다. */
  #sent: Map<string, number> | undefined;
  /** 읽는 동안 새 이벤트가 생긴 방입니다. */
  readonly #dirty = new Set<string>();
  readonly #sending = new Set<string>();
  /** 동기화하는 동안 바뀐 상태입니다. 먼저 읽기 시작한 동기화 결과보다 새로우므로 뒤에 보냅니다. */
  #latestSnapshot: Snapshot | undefined;
  /** 동기화를 새로 시작하면 이전 동기화의 작업을 멈춥니다. */
  #syncNumber = 0;
  #closed = false;

  constructor(options: ClientSessionOptions) {
    this.#options = options;
    this.deviceId = options.deviceId;
    this.#ephemeral = new EphemeralBatch(options.clock, (items) => {
      this.send({ type: 'ephemeral', items });
    });
  }

  close(): void {
    this.#closed = true;
    this.#syncNumber++;
    this.#ephemeral.dispose();
  }

  send(message: PcMessage | { type: 'room.event'; event: RoomEvent }): void {
    if (!this.#closed) this.#options.send(encodeMessage(message));
  }

  sendSnapshot(snapshot: Snapshot): void {
    if (this.#sent) this.send({ type: 'snapshot', snapshot: this.#readable(snapshot) });
    else this.#latestSnapshot = snapshot;
  }

  addEphemeral(item: Ephemeral): void {
    if (this.#sent) this.#ephemeral.add(item);
  }

  /** 이 방에 새 이벤트가 저장됐습니다. */
  notify(roomId: string): void {
    this.#dirty.add(roomId);
    if (this.#sent) void this.#sendEvents(roomId, this.#sent, this.#syncNumber);
  }

  handleMessage(bytes: Uint8Array): void {
    const value = decodeMessage(bytes);
    const parsed = phoneRequestSchema.safeParse(value);
    if (parsed.success) {
      void this.#handleRequest(parsed.data);
      return;
    }
    this.#log('request.invalid');
    const id = z.object({ id: z.uuid() }).safeParse(value);
    if (id.success) {
      this.#respond(id.data.id, failure('INVALID_INPUT', t('connection.request-wasnt-understood')));
    }
  }

  async #handleRequest(request: PhoneRequest): Promise<void> {
    const { executor, handler } = this.#options;
    const { deviceId } = this;
    if (request.type === 'sync.start') return this.#sync(request);
    if (request.type === 'file.read') return this.#sendBlobChunk(request);
    const outcome = await executor.execute(deviceId, request, () =>
      handler.execute(request, { deviceId }),
    );
    this.#respond(request.id, outcome);
  }

  async #sync({ id, cursors }: Extract<PhoneRequest, { type: 'sync.start' }>): Promise<void> {
    const syncNumber = ++this.#syncNumber;
    this.#sent = undefined;
    this.#ephemeral.dispose();
    let snapshot: Snapshot;
    try {
      snapshot = await this.#options.handler.snapshot();
    } catch (error) {
      this.#log('sync.failed', errorName(error));
      this.#respond(id, failure('INTERNAL', t('connection.couldnt-sync')));
      return;
    }
    if (syncNumber !== this.#syncNumber) return;

    // 폰이 모르는 방은 지금부터 보냅니다. 이전 기록은 폰이 `room.history`로 받습니다.
    const sent = new Map(
      snapshot.rooms.map((room) => [
        room.id,
        Math.min(cursors[room.id] ?? room.lastSeq, room.lastSeq),
      ]),
    );
    this.#sent = sent;
    this.send({ type: 'snapshot', syncId: id, snapshot: this.#readable(snapshot) });
    if (this.#latestSnapshot) this.sendSnapshot(this.#latestSnapshot);
    this.#latestSnapshot = undefined;
    // 이 뒤의 조각은 `addEphemeral`로 이어집니다.
    for (const answer of this.#options.handler.currentAnswers()) this.#ephemeral.add(answer);
    const behind = snapshot.rooms.filter((room) => (sent.get(room.id) ?? 0) < room.lastSeq);
    for (const roomId of new Set([...behind.map((room) => room.id), ...this.#dirty])) {
      void this.#sendEvents(roomId, sent, syncNumber);
    }
  }

  /**
   * 저장소에서 이어지는 이벤트를 읽어 보냅니다. 새 이벤트도 같은 경로로 보내므로
   * 이전 기록을 보내는 중에 생긴 이벤트가 앞지르거나 빠지지 않습니다.
   */
  async #sendEvents(roomId: string, sent: Map<string, number>, syncNumber: number): Promise<void> {
    const job = `${syncNumber}:${roomId}`;
    if (this.#sending.has(job)) return;
    this.#sending.add(job);
    try {
      let hasMore = true;
      while (hasMore) {
        this.#dirty.delete(roomId);
        const after = sent.get(roomId) ?? 0;
        const events = await this.#options.handler.eventsAfter(roomId, after, EVENTS_PER_READ);
        if (syncNumber !== this.#syncNumber) return;
        if (events.length > 0) this.#ephemeral.flush();
        for (const event of events) {
          this.send({ type: 'room.event', event });
          sent.set(roomId, event.seq);
        }
        hasMore = events.length === EVENTS_PER_READ || this.#dirty.has(roomId);
      }
    } catch (error) {
      // 다음 이벤트가 생기거나 다시 연결할 때 같은 자리부터 다시 보냅니다.
      this.#log('events.failed', errorName(error), roomId);
    } finally {
      this.#sending.delete(job);
    }
  }

  async #sendBlobChunk({
    id,
    blobId,
    offset,
  }: Extract<PhoneRequest, { type: 'file.read' }>): Promise<void> {
    const { executor, handler } = this.#options;
    const outcome = await executor.read(this.deviceId, { id, type: 'file.read' }, () =>
      handler.readBlob(blobId, offset, BLOB_CHUNK_BYTES),
    );
    if (outcome.ok) {
      this.send({ type: 'blob.chunk', requestId: id, blobId, offset, ...outcome.value });
    } else {
      this.#respond(id, outcome);
    }
  }

  #readable(snapshot: Snapshot): Snapshot {
    return snapshotForPeer(snapshot, this.#options.version);
  }

  #respond(id: string, outcome: Extract<PcMessage, { type: 'response' }>['outcome']): void {
    this.send({ type: 'response', id, outcome });
  }

  #log(event: string, reason?: string, roomId?: string): void {
    this.#options.log({
      event,
      deviceId: this.deviceId,
      ...(reason !== undefined && { reason }),
      ...(roomId !== undefined && { roomId }),
    });
  }
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}
