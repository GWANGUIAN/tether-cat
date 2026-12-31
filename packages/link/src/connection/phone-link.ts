import { tr } from '@tethercat/i18n';
import {
  type AppError,
  AppErrorException,
  type BlobChunk,
  createAppError,
  isCompatibleVersion,
  type PhoneRequest,
  PROTOCOL_VERSION,
} from '@tethercat/protocol';
import type { Frame } from '@tethercat/protocol/relay';
import type { z } from 'zod';
import { createId } from '../bytes.js';
import { type Clock, systemClock } from '../clock.js';
import type { DeviceIdentity, PairedPc } from '../identity.js';
import { decodeMessage, encodeMessage } from '../message-codec.js';
import { SecureChannel } from '../secure-channel.js';
import { LinkSecurityError } from '../security-error.js';
import type { ConnectTransport } from '../transport.js';
import { reconnectHelloSchema } from './handshake-messages.js';
import { MessageClient, type MessageClientEvents, offlineError } from './message-client.js';
import { ReconnectingTransport } from './reconnecting-transport.js';
import { HANDSHAKE_TIMEOUT_MS, PING_AFTER_MS, PONG_TIMEOUT_MS } from './timings.js';

export type PhoneLinkState =
  | { status: 'stopped' }
  | { status: 'connecting' }
  | { status: 'online' }
  /** 자동으로 다시 연결하지 않습니다. 업데이트나 다시 연결하기가 필요합니다. */
  | { status: 'failed'; error: AppError };

export interface PhoneLinkOptions extends MessageClientEvents {
  identity: DeviceIdentity;
  pc: PairedPc;
  connect: ConnectTransport;
  onStateChange: (state: PhoneLinkState) => void;
  clock?: Clock;
  random?: () => number;
}

/** 폰 쪽의 연결입니다. 끊기면 다시 연결하고, 놓친 이벤트와 답을 받지 못한 요청을 이어 갑니다. */
export class PhoneLink {
  readonly #options: PhoneLinkOptions;
  readonly #clock: Clock;
  readonly #transport: ReconnectingTransport;
  readonly #messages: MessageClient;
  #state: PhoneLinkState = { status: 'stopped' };
  #channel: SecureChannel | undefined;
  #cancelTimer: (() => void) | undefined;

  constructor(options: PhoneLinkOptions) {
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#messages = new MessageClient({
      ...options,
      clock: this.#clock,
      send: (bytes) => this.#channel?.sendMessage(bytes),
      refusal: () => {
        if (this.#state.status === 'failed') return new AppErrorException(this.#state.error);
        return this.#state.status === 'stopped' ? offlineError() : undefined;
      },
      onBroken: () => this.#transport.fail(),
    });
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
    this.#messages.rejectAll(offlineError());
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
  request<T>(
    message: Exclude<PhoneRequest, { type: 'sync.start' | 'file.read' }>,
    resultSchema: z.ZodType<T>,
    timeoutMs?: number,
  ): Promise<T> {
    return this.#messages.request(message, resultSchema, timeoutMs);
  }

  /** 파일 조각 하나를 받습니다. 전체를 받으려면 `downloadBlob`을 씁니다. */
  readBlobChunk(blobId: string, offset: number): Promise<BlobChunk> {
    return this.#messages.readBlobChunk(blobId, offset);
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
      if (input.kind === 'message') this.#messages.receive(input.bytes);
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
        createAppError(
          'VERSION_MISMATCH',
          tr(
            'PC와 폰의 앱 버전이 다릅니다. 업데이트해 주세요.',
            'The apps on your PC and phone are different versions. Please update them.',
          ),
        ),
      );
      return;
    }
    this.#watchSilence();
    this.#messages.open();
    this.#setState({ status: 'online' });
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
    this.#messages.close();
  }

  #fail(error: AppError): void {
    this.#transport.stop();
    this.#closeChannel();
    this.#setState({ status: 'failed', error });
    this.#messages.rejectAll(new AppErrorException(error));
  }

  #setState(state: PhoneLinkState): void {
    if (state.status === this.#state.status) return;
    this.#state = state;
    this.#options.onStateChange(state);
  }
}
