import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  type BlobChunk,
  createAppError,
  type Ephemeral,
  type PcMessage,
  pcMessageSchema,
  type PhoneRequest,
  type ReceivedRoomEvent,
  type Snapshot,
} from '@tethercat/protocol';
import type { z } from 'zod';
import { createId } from '../bytes.js';
import type { Clock } from '../clock.js';
import type { LinkLog } from '../log.js';
import { decodeMessage, encodeMessage } from '../message-codec.js';
import { RoomCursors } from './room-cursors.js';
import { REQUEST_TIMEOUT_MS } from './timings.js';

export interface MessageClientEvents {
  /** 폰에 저장해 둔 방별 마지막 순번. `onRoomStart`와 `onEvent`에서 받은 값을 저장합니다. */
  cursors: Readonly<Record<string, number>>;
  onSnapshot: (snapshot: Snapshot) => void;
  /** 방마다 순번이 하나씩 늘어나는 순서로, 한 번씩만 부릅니다. 던지면 나중에 다시 받습니다. */
  onEvent: (event: ReceivedRoomEvent) => void;
  onEphemeral: (items: Ephemeral[]) => void;
  /**
   * 이 방은 `seq` 다음 이벤트부터 받습니다. 처음 알게 된 방이거나 PC의 기록이 이전으로 돌아간
   * 방입니다. 저장된 이벤트를 버리고 `seq`를 이 방의 순번으로 저장해야 합니다. 저장하지 않으면
   * 첫 이벤트를 받기 전에 앱을 다시 켰을 때 그 사이의 이벤트가 빠집니다.
   */
  onRoomStart: (roomId: string, seq: number) => void;
  log: LinkLog;
}

export interface MessageClientOptions extends MessageClientEvents {
  clock: Clock;
  /** 연결된 동안에만 부릅니다. */
  send: (bytes: Uint8Array) => void;
  /** 있으면 요청을 받지 않고 바로 이 오류로 실패합니다. */
  refusal: () => AppErrorException | undefined;
  /** 이어서 받을 수 없습니다. 새로 연결해 `open`을 다시 불러야 합니다. */
  onBroken: () => void;
}

interface PendingRequest {
  message: PhoneRequest;
  resolve: (result: unknown) => void;
  reject: (error: AppErrorException) => void;
}

/**
 * 화면 쪽에서 PC와 메시지를 주고받습니다. 놓친 이벤트와 답을 받지 못한 요청을 이어 가며, 메시지를 무엇으로
 * 나르는지는 모릅니다. 폰은 중계 서버로, PC 화면은 IPC로 나릅니다.
 */
export class MessageClient {
  readonly #options: MessageClientOptions;
  readonly #cursors: RoomCursors;
  readonly #pending = new Map<string, PendingRequest>();
  #isOpen = false;
  /** 답을 기다리는 `sync.start`의 ID. 이때 오는 이벤트는 다시 받을 것이므로 버립니다. */
  #syncId: string | undefined;
  /** 다시 동기화해도 채워지지 않은 자리입니다. 같은 자리에서 끝없이 반복하지 않게 합니다. */
  #requestedGap: string | undefined;

  constructor(options: MessageClientOptions) {
    this.#options = options;
    this.#cursors = new RoomCursors(options.cursors);
  }

  /** 연결됐습니다. 동기화를 시작하고, 답을 받지 못한 요청을 같은 `id`로 다시 보냅니다. */
  open(): void {
    this.#isOpen = true;
    this.#startSync();
    for (const { message } of this.#pending.values()) this.#sendMessage(message);
  }

  /** 끊겼습니다. 답을 받지 못한 요청은 다시 연결되기를 기다립니다. */
  close(): void {
    this.#isOpen = false;
    this.#syncId = undefined;
  }

  rejectAll(error: AppErrorException): void {
    for (const pending of this.#pending.values()) pending.reject(error);
  }

  /**
   * 요청을 보내고 답을 기다립니다. 끊기면 다시 연결한 뒤 같은 `id`로 보내므로 PC는 한 번만
   * 실행합니다. 시간 안에 답이 없으면 `PC_OFFLINE`이며, 실행됐을 수도 있으므로 다시 보낼 때는
   * 같은 `id`를 써야 합니다.
   */
  async request<T>(
    message: Exclude<PhoneRequest, { type: 'sync.start' | 'file.read' }>,
    resultSchema: z.ZodType<T>,
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<T> {
    const parsed = resultSchema.safeParse(await this.#send(message, timeoutMs));
    if (parsed.success) return parsed.data;
    this.#options.log({ event: 'response.invalid', requestType: message.type });
    throw new AppErrorException(
      createAppError(
        'INTERNAL',
        tr('PC의 답을 이해하지 못했습니다.', 'Couldn’t read the reply from your PC.'),
      ),
    );
  }

  /** 파일 조각 하나를 받습니다. 전체를 받으려면 `downloadBlob`을 씁니다. */
  async readBlobChunk(blobId: string, offset: number): Promise<BlobChunk> {
    const result = await this.#send(
      { id: createId(), type: 'file.read', blobId, offset },
      REQUEST_TIMEOUT_MS,
    );
    if (isBlobChunk(result)) return result;
    throw new AppErrorException(
      createAppError(
        'INTERNAL',
        tr('PC의 답을 이해하지 못했습니다.', 'Couldn’t read the reply from your PC.'),
      ),
    );
  }

  #send(message: PhoneRequest, timeoutMs: number): Promise<unknown> {
    const refusal = this.#options.refusal();
    if (refusal) return Promise.reject(refusal);
    if (this.#pending.has(message.id)) {
      return Promise.reject(new Error('같은 id의 요청이 이미 답을 기다리고 있습니다.'));
    }
    return new Promise((resolve, reject) => {
      const cancelTimeout = this.#options.clock.schedule(timeoutMs, () =>
        settle(reject, offlineError()),
      );
      const settle = <T>(finish: (value: T) => void, value: T) => {
        cancelTimeout();
        this.#pending.delete(message.id);
        finish(value);
      };
      this.#pending.set(message.id, {
        message,
        resolve: (result) => settle(resolve, result),
        reject: (error) => settle(reject, error),
      });
      if (this.#isOpen) this.#sendMessage(message);
    });
  }

  #startSync(): void {
    const id = createId();
    this.#syncId = id;
    this.#sendMessage({ id, type: 'sync.start', cursors: this.#cursors.toRecord() });
  }

  /** 받은 메시지 하나를 처리합니다. 형식이 깨졌으면 `LinkSecurityError`를 던집니다. */
  receive(bytes: Uint8Array): void {
    const parsed = pcMessageSchema.safeParse(decodeMessage(bytes));
    if (!parsed.success) {
      // 더 새 버전의 메시지일 수 있어 연결은 유지합니다. 이벤트였다면 순번으로 알아냅니다.
      this.#options.log({ event: 'message.unknown' });
      return;
    }
    const message = parsed.data;
    switch (message.type) {
      case 'response':
        this.#handleResponse(message);
        return;
      case 'blob.chunk':
        this.#pending.get(message.requestId)?.resolve(message);
        return;
      case 'snapshot':
        this.#handleSnapshot(message);
        return;
      case 'room.event':
        this.#handleEvent(message.event);
        return;
      case 'ephemeral':
        this.#options.onEphemeral(message.items);
        return;
    }
  }

  #handleResponse({ id, outcome }: Extract<PcMessage, { type: 'response' }>): void {
    if (id === this.#syncId) {
      // 동기화 요청에 `response`가 오는 경우는 실패뿐입니다. 새로 연결해 다시 시도합니다.
      this.#options.log({ event: 'sync.failed' });
      this.#options.onBroken();
      return;
    }
    const pending = this.#pending.get(id);
    if (outcome.ok) pending?.resolve(outcome.result);
    else pending?.reject(new AppErrorException(outcome.error));
  }

  #handleSnapshot({ syncId, snapshot }: Extract<PcMessage, { type: 'snapshot' }>): void {
    if (syncId !== undefined) {
      if (syncId !== this.#syncId) return;
      this.#syncId = undefined;
      for (const { roomId, seq } of this.#cursors.align(snapshot.rooms)) {
        this.#options.onRoomStart(roomId, seq);
      }
    }
    this.#options.onSnapshot(snapshot);
  }

  #handleEvent(event: ReceivedRoomEvent): void {
    if (this.#syncId !== undefined) return;
    const { roomId, seq } = event;
    const position = this.#cursors.check(roomId, seq);
    if (position === 'duplicate') return;
    if (position === 'gap') {
      const gap = `${roomId}:${this.#cursors.toRecord()[roomId] ?? 0}`;
      if (gap !== this.#requestedGap) {
        this.#requestedGap = gap;
        this.#options.log({ event: 'events.gap', roomId });
        this.#startSync();
        return;
      }
      // PC에도 없는 이벤트입니다. 방 전체가 멈추지 않도록 기록을 남기고 넘어갑니다.
      this.#options.log({ event: 'events.missing', roomId });
    }
    try {
      this.#options.onEvent(event);
    } catch (error) {
      // 저장하지 못한 이벤트를 받은 것으로 치지 않고, 다시 연결해 같은 자리부터 받습니다.
      this.#options.log({
        event: 'event.rejected',
        roomId,
        reason: error instanceof Error ? error.name : typeof error,
      });
      this.#options.onBroken();
      return;
    }
    this.#cursors.advance(roomId, seq);
  }

  #sendMessage(message: PhoneRequest): void {
    this.#options.send(encodeMessage(message));
  }
}

export function offlineError(): AppErrorException {
  return new AppErrorException(
    createAppError('PC_OFFLINE', tr('PC와 연결되지 않았습니다.', 'Not connected to your PC.')),
  );
}

function isBlobChunk(value: unknown): value is BlobChunk {
  return (
    typeof value === 'object' && value !== null && 'type' in value && value.type === 'blob.chunk'
  );
}
