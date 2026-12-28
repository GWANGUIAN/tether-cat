import {
  type AppError,
  AppErrorException,
  type BlobChunk,
  createAppError,
  type Ephemeral,
  isCompatibleVersion,
  type PcMessage,
  pcMessageSchema,
  type PhoneRequest,
  PROTOCOL_VERSION,
  type ReceivedRoomEvent,
  type Snapshot,
} from '@tethercat/protocol';
import type { Frame } from '@tethercat/protocol/relay';
import type { z } from 'zod';
import { createId } from '../bytes.js';
import { type Clock, systemClock } from '../clock.js';
import type { DeviceIdentity, PairedPc } from '../identity.js';
import type { LinkLog } from '../log.js';
import { decodeMessage, encodeMessage } from '../message-codec.js';
import { SecureChannel } from '../secure-channel.js';
import { LinkSecurityError } from '../security-error.js';
import type { ConnectTransport } from '../transport.js';
import { reconnectHelloSchema } from './handshake-messages.js';
import { ReconnectingTransport } from './reconnecting-transport.js';
import { RoomCursors } from './room-cursors.js';
import {
  HANDSHAKE_TIMEOUT_MS,
  PING_AFTER_MS,
  PONG_TIMEOUT_MS,
  REQUEST_TIMEOUT_MS,
} from './timings.js';

export type PhoneLinkState =
  | { status: 'stopped' }
  | { status: 'connecting' }
  | { status: 'online' }
  /** 자동으로 다시 연결하지 않습니다. 업데이트나 다시 연결하기가 필요합니다. */
  | { status: 'failed'; error: AppError };

export interface PhoneLinkOptions {
  identity: DeviceIdentity;
  pc: PairedPc;
  connect: ConnectTransport;
  /** 폰에 저장해 둔 방별 마지막 순번. `onRoomStart`와 `onEvent`에서 받은 값을 저장합니다. */
  cursors: Readonly<Record<string, number>>;
  onStateChange: (state: PhoneLinkState) => void;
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
  clock?: Clock;
  random?: () => number;
}

interface PendingRequest {
  message: PhoneRequest;
  resolve: (result: unknown) => void;
  reject: (error: AppErrorException) => void;
}

/** 폰 쪽의 연결입니다. 끊기면 다시 연결하고, 놓친 이벤트와 답을 받지 못한 요청을 이어 갑니다. */
export class PhoneLink {
  readonly #options: PhoneLinkOptions;
  readonly #clock: Clock;
  readonly #transport: ReconnectingTransport;
  readonly #cursors: RoomCursors;
  readonly #pending = new Map<string, PendingRequest>();
  #state: PhoneLinkState = { status: 'stopped' };
  #channel: SecureChannel | undefined;
  #cancelTimer: (() => void) | undefined;
  /** 답을 기다리는 `sync.start`의 ID. 이때 오는 이벤트는 다시 받을 것이므로 버립니다. */
  #syncId: string | undefined;
  /** 다시 동기화해도 채워지지 않은 자리입니다. 같은 자리에서 끝없이 반복하지 않게 합니다. */
  #requestedGap: string | undefined;

  constructor(options: PhoneLinkOptions) {
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#cursors = new RoomCursors(options.cursors);
    this.#transport = new ReconnectingTransport({
      connect: options.connect,
      clock: this.#clock,
      random: options.random ?? Math.random,
      onOpen: () => this.#startHandshake(),
      onFrame: (frame) => this.#receive(frame),
      onLost: () => {
        this.#closeChannel();
        this.#setState({ status: 'connecting' });
      },
      onRejected: (error) => this.#fail(error),
    });
  }

  get state(): PhoneLinkState {
    return this.#state;
  }

  start(): void {
    if (this.#state.status === 'connecting' || this.#state.status === 'online') return;
    this.#setState({ status: 'connecting' });
    this.#transport.start();
  }

  /** 연결을 끝냅니다. 답을 받지 못한 요청은 `PC_OFFLINE`으로 실패합니다. */
  stop(): void {
    this.#transport.stop();
    this.#closeChannel();
    this.#setState({ status: 'stopped' });
    this.#rejectAll(offlineError());
  }

  /** 앱이 앞으로 왔거나 네트워크가 바뀌었거나 PC가 다시 접속했을 때 부릅니다. */
  reconnectNow(): void {
    this.#transport.retryNow();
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
    throw new AppErrorException(createAppError('INTERNAL', 'PC의 답을 이해하지 못했습니다.'));
  }

  /** 파일 조각 하나를 받습니다. 전체를 받으려면 `downloadBlob`을 씁니다. */
  async readBlobChunk(blobId: string, offset: number): Promise<BlobChunk> {
    const result = await this.#send(
      { id: createId(), type: 'file.read', blobId, offset },
      REQUEST_TIMEOUT_MS,
    );
    if (isBlobChunk(result)) return result;
    throw new AppErrorException(createAppError('INTERNAL', 'PC의 답을 이해하지 못했습니다.'));
  }

  #send(message: PhoneRequest, timeoutMs: number): Promise<unknown> {
    if (this.#state.status === 'failed') {
      return Promise.reject(new AppErrorException(this.#state.error));
    }
    if (this.#state.status === 'stopped') return Promise.reject(offlineError());
    if (this.#pending.has(message.id)) {
      return Promise.reject(new Error('같은 id의 요청이 이미 답을 기다리고 있습니다.'));
    }
    return new Promise((resolve, reject) => {
      const cancelTimeout = this.#clock.schedule(timeoutMs, () => settle(reject, offlineError()));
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
      if (this.#state.status === 'online') this.#sendMessage(message);
    });
  }

  #startHandshake(): void {
    const { identity, pc } = this.#options;
    const channel = new SecureChannel({
      purpose: 'reconnect',
      role: 'initiator',
      localId: identity.deviceId,
      remoteId: pc.deviceId,
      sid: createId(),
      staticKeys: identity.linkKeys,
      remotePublicKey: pc.linkPublicKey,
      send: (frame) => this.#transport.send(frame),
    });
    this.#channel = channel;
    this.#restartTimer(HANDSHAKE_TIMEOUT_MS, () => this.#transport.fail());
    channel.sendHandshake(encodeMessage({ protocolVersion: PROTOCOL_VERSION }));
  }

  #receive(frame: Frame): void {
    const channel = this.#channel;
    // 이전 연결의 봉투가 늦게 도착할 수 있습니다.
    if (!channel || frame.sid !== channel.sid || frame.from !== channel.remoteId) return;
    try {
      const input = channel.receive(frame);
      if (input.kind === 'replayed') return;
      if (input.kind === 'handshake') {
        this.#finishHandshake(input.payload);
        return;
      }
      this.#watchSilence();
      if (input.kind === 'ping') channel.sendPong();
      if (input.kind === 'message') this.#handleMessage(input.bytes);
    } catch (error) {
      if (!(error instanceof LinkSecurityError)) throw error;
      this.#options.log({ event: 'link.broken', reason: error.reason });
      this.#transport.fail();
    }
  }

  #finishHandshake(payload: Uint8Array): void {
    const hello = reconnectHelloSchema.safeParse(decodeMessage(payload));
    if (!hello.success) throw new LinkSecurityError('malformed');
    if (!isCompatibleVersion(hello.data.protocolVersion, PROTOCOL_VERSION)) {
      this.#fail(
        createAppError('VERSION_MISMATCH', 'PC와 폰의 앱 버전이 다릅니다. 업데이트해 주세요.'),
      );
      return;
    }
    this.#watchSilence();
    this.#startSync();
    for (const { message } of this.#pending.values()) this.#sendMessage(message);
    this.#setState({ status: 'online' });
  }

  #startSync(): void {
    const id = createId();
    this.#syncId = id;
    this.#sendMessage({ id, type: 'sync.start', cursors: this.#cursors.toRecord() });
  }

  #handleMessage(bytes: Uint8Array): void {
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
      this.#transport.fail();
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
      this.#transport.fail();
      return;
    }
    this.#cursors.advance(roomId, seq);
  }

  #sendMessage(message: PhoneRequest): void {
    this.#channel?.sendMessage(encodeMessage(message));
  }

  #watchSilence(): void {
    this.#restartTimer(PING_AFTER_MS, () => {
      this.#channel?.sendPing();
      this.#restartTimer(PONG_TIMEOUT_MS, () => this.#transport.fail());
    });
  }

  #restartTimer(delayMs: number, run: () => void): void {
    this.#cancelTimer?.();
    this.#cancelTimer = this.#clock.schedule(delayMs, run);
  }

  #closeChannel(): void {
    this.#cancelTimer?.();
    this.#cancelTimer = undefined;
    this.#channel = undefined;
    this.#syncId = undefined;
  }

  #fail(error: AppError): void {
    this.#transport.stop();
    this.#closeChannel();
    this.#setState({ status: 'failed', error });
    this.#rejectAll(new AppErrorException(error));
  }

  #rejectAll(error: AppErrorException): void {
    for (const pending of this.#pending.values()) pending.reject(error);
  }

  #setState(state: PhoneLinkState): void {
    if (state.status === this.#state.status) return;
    this.#state = state;
    this.#options.onStateChange(state);
  }
}

function offlineError(): AppErrorException {
  return new AppErrorException(createAppError('PC_OFFLINE', 'PC와 연결되지 않았습니다.'));
}

function isBlobChunk(value: unknown): value is BlobChunk {
  return (
    typeof value === 'object' && value !== null && 'type' in value && value.type === 'blob.chunk'
  );
}
