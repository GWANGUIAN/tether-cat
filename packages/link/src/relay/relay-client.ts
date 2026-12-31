import { tr } from '@tethercat/i18n';
import { createAppError } from '@tethercat/protocol';
import {
  connectPath,
  decodeFrame,
  encodeFrame,
  type PhoneRelayRequest,
  type PushTarget,
  RELAY_PING,
  RELAY_PONG,
  type RelayErrorCode,
  type RelayMessage,
  relayMessageSchema,
  type RelayRequest,
} from '@tethercat/protocol/relay';
import { bytesToHex, createId } from '../bytes.js';
import { type Clock, systemClock } from '../clock.js';
import { signAuthChallenge } from '../device-auth.js';
import type { DeviceIdentity, PairedPhone } from '../identity.js';
import {
  type ConnectTransport,
  type Transport,
  type TransportHandlers,
  TransportRejectedError,
} from '../transport.js';

/** 접속과 인증, 요청의 답을 기다리는 시간 */
const RESPONSE_TIMEOUT_MS = 10_000;
/** 중계 서버가 푸시 서버에 두 번까지 보내는 시간을 기다립니다. */
const PUSH_TIMEOUT_MS = 20_000;
/** 이 시간 동안 받은 것이 없으면 중계 서버까지의 연결이 살아 있는지 확인합니다. */
const PING_AFTER_MS = 30_000;

export interface RelayClientOptions {
  /** `wss://`로 시작하는 중계 서버 주소 */
  relayUrl: string;
  /** 접속할 PC. PC 자신이면 `identity.deviceId`와 같습니다. */
  pcDeviceId: string;
  identity: DeviceIdentity;
  /**
   * 상대의 접속 상태입니다. 폰은 PC가 접속했다는 알림을 받으면 `PhoneLink.reconnectNow()`를
   * 불러야 합니다. 단, 접속한 직후에 오는 첫 알림은 현재 상태이므로 제외합니다.
   */
  onPresence?: (deviceId: string, online: boolean) => void;
  clock?: Clock;
}

/** 중계 서버가 요청을 거부했거나(`code`) 답을 받기 전에 연결이 끊겼습니다. */
export class RelayRequestError extends Error {
  override readonly name = 'RelayRequestError';

  constructor(readonly code: RelayErrorCode | 'DISCONNECTED') {
    super(code);
  }
}

/** 종류마다 따로 `id`를 뺍니다. 그냥 `Omit`을 쓰면 공통 필드만 남습니다. */
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;

/** 중계 서버에 접속하고 인증합니다. `connect`를 `PcLink`나 `PhoneLink`에 넘겨 씁니다. */
export class RelayClient {
  readonly #options: RelayClientOptions;
  readonly #clock: Clock;
  #connection: RelayConnection | undefined;

  constructor(options: RelayClientOptions) {
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
  }

  readonly connect: ConnectTransport = async (handlers) => {
    const connection = new RelayConnection(this.#options, this.#clock, handlers);
    await connection.opened;
    this.#connection = connection;
    return connection;
  };

  /** PC 전용. 폰을 저장하기 전에 불러 중계 서버가 폰을 받아들이게 합니다. */
  registerPhone(phone: Pick<PairedPhone, 'deviceId' | 'signingPublicKey'>): Promise<void> {
    return this.#request({
      type: 'device.register',
      deviceId: phone.deviceId,
      publicKey: bytesToHex(phone.signingPublicKey),
    });
  }

  /** PC 전용. 폰의 연결을 바로 끊습니다. PC 자신의 ID면 중계 서버의 등록 정보를 모두 지웁니다. */
  revokeDevice(deviceId: string): Promise<void> {
    return this.#request({ type: 'device.revoke', deviceId });
  }

  /** PC 전용. QR이나 코드를 화면에 보이기 전에 부릅니다. 이전 연결 창은 닫힙니다. */
  openPairing(code?: string): Promise<void> {
    return this.#request({ type: 'pairing.open', ...(code !== undefined && { code }) });
  }

  /** PC 전용. 연결이 끝났거나 취소했을 때 부릅니다. 진행 중인 폰도 끊깁니다. */
  closePairing(): Promise<void> {
    return this.#request({ type: 'pairing.close' });
  }

  /** PC 전용. 폰에 알림을 보냅니다. 폰이 알림을 켜지 않았으면 `PUSH_UNAVAILABLE`입니다. */
  requestPush(
    push: Omit<Extract<RelayRequest, { type: 'push.request' }>, 'type' | 'id'>,
  ): Promise<void> {
    return this.#request({ type: 'push.request', ...push });
  }

  /** 폰 전용. 이 폰의 알림을 받을 주소를 등록하거나, 없으면 지웁니다. */
  setPushTarget(target: PushTarget | undefined): Promise<void> {
    return this.#request(target ? { type: 'push.register', target } : { type: 'push.unregister' });
  }

  async #request(body: WithoutId<RelayRequest | PhoneRelayRequest>): Promise<void> {
    if (!this.#connection) throw new RelayRequestError('DISCONNECTED');
    await this.#connection.request({ ...body, id: createId() });
  }
}

/** WebSocket 하나입니다. 끊기면 다시 쓰지 않습니다. */
class RelayConnection implements Transport {
  readonly opened: Promise<void>;
  readonly #options: RelayClientOptions;
  readonly #clock: Clock;
  readonly #handlers: TransportHandlers;
  readonly #socket: WebSocket;
  readonly #requests = new Map<string, (error?: RelayRequestError) => void>();
  readonly #resolveOpened: () => void;
  readonly #rejectOpened: (error: Error) => void;
  #state: 'connecting' | 'open' | 'closed' = 'connecting';
  #cancelTimer: () => void;

  constructor(options: RelayClientOptions, clock: Clock, handlers: TransportHandlers) {
    this.#options = options;
    this.#clock = clock;
    this.#handlers = handlers;
    const { promise, resolve, reject } = withResolvers();
    this.opened = promise;
    this.#resolveOpened = resolve;
    this.#rejectOpened = reject;
    this.#cancelTimer = clock.schedule(RESPONSE_TIMEOUT_MS, () => this.#end());
    this.#socket = new WebSocket(new URL(connectPath(options.pcDeviceId), options.relayUrl).href);
    this.#socket.binaryType = 'arraybuffer';
    this.#socket.addEventListener('message', ({ data }) => this.#receive(data));
    this.#socket.addEventListener('close', () => this.#end());
    this.#socket.addEventListener('error', () => this.#end());
  }

  send(frame: Parameters<Transport['send']>[0]): void {
    if (this.#state === 'open') this.#socket.send(encodeFrame(frame));
  }

  close(): void {
    this.#end({ notify: false });
  }

  request(request: RelayRequest | PhoneRelayRequest): Promise<void> {
    if (this.#state !== 'open') return Promise.reject(new RelayRequestError('DISCONNECTED'));
    const timeoutMs = request.type === 'push.request' ? PUSH_TIMEOUT_MS : RESPONSE_TIMEOUT_MS;
    return new Promise((resolve, reject) => {
      const settle = (error?: RelayRequestError) => {
        cancelTimeout();
        this.#requests.delete(request.id);
        if (error) reject(error);
        else resolve();
      };
      const cancelTimeout = this.#clock.schedule(timeoutMs, () =>
        settle(new RelayRequestError('DISCONNECTED')),
      );
      this.#requests.set(request.id, settle);
      this.#socket.send(JSON.stringify(request));
    });
  }

  #receive(data: unknown): void {
    if (this.#state === 'closed') return;
    if (this.#state === 'open') this.#watchSilence();
    if (data instanceof ArrayBuffer) {
      const frame = this.#state === 'open' ? decodeFrame(new Uint8Array(data)) : undefined;
      if (frame) this.#handlers.onFrame(frame);
      return;
    }
    if (data === RELAY_PONG || typeof data !== 'string') return;
    const message = parseMessage(data);
    if (message) this.#handleMessage(message);
  }

  #handleMessage(message: RelayMessage): void {
    switch (message.type) {
      case 'auth.challenge':
        this.#prove(message.nonce);
        return;
      case 'auth.ok':
        if (this.#state !== 'connecting') return;
        this.#state = 'open';
        this.#watchSilence();
        this.#resolveOpened();
        return;
      case 'presence':
        this.#options.onPresence?.(message.deviceId, message.online);
        return;
      case 'ack':
        this.#requests.get(message.id)?.();
        return;
      case 'error':
        this.#handleError(message.code, message.id);
        return;
      case 'auth.proof':
      case 'push.request':
      case 'push.register':
      case 'push.unregister':
      case 'device.register':
      case 'device.revoke':
      case 'pairing.open':
      case 'pairing.close':
      // 기기가 보내는 메시지라 중계 서버에서 올 일이 없습니다.
    }
  }

  #prove(nonce: string): void {
    if (this.#state !== 'connecting') return;
    const { identity, relayUrl, pcDeviceId } = this.#options;
    const { deviceId, signingKeys } = identity;
    const relayOrigin = new URL(relayUrl).origin;
    const proof: RelayMessage = {
      type: 'auth.proof',
      deviceId,
      signature: signAuthChallenge({ relayOrigin, deviceId, nonce }, signingKeys.secretKey),
      ...(deviceId !== pcDeviceId && { publicKey: bytesToHex(signingKeys.publicKey) }),
    };
    this.#socket.send(JSON.stringify(proof));
  }

  #handleError(code: RelayErrorCode, requestId: string | undefined): void {
    if (requestId !== undefined) {
      this.#requests.get(requestId)?.(new RelayRequestError(code));
      return;
    }
    // 상대가 없으면 `link`가 응답 없음으로 알아냅니다. 나머지 오류 뒤에는 서버가 연결을 끊습니다.
    if (code === 'PEER_OFFLINE') return;
    // 폰은 거부되면 저장한 대화를 지웁니다. `UNAUTHORIZED`는 네트워크가 느려 인증이 늦어져도 오므로
    // 해제로 보지 않고 다시 시도합니다.
    const rejected = code === 'NOT_REGISTERED';
    this.#end({
      error: rejected
        ? new TransportRejectedError(
            createAppError(
              'PAIRING_FAILED',
              tr(
                '연결이 해제된 기기입니다. PC에서 다시 연결해 주세요.',
                'This device was disconnected. Connect it again from your PC.',
              ),
            ),
          )
        : new Error(`relay rejected: ${code}`),
    });
  }

  #watchSilence(): void {
    this.#cancelTimer();
    this.#cancelTimer = this.#clock.schedule(PING_AFTER_MS, () => {
      this.#socket.send(RELAY_PING);
      this.#cancelTimer = this.#clock.schedule(RESPONSE_TIMEOUT_MS, () => this.#end());
    });
  }

  #end({ error, notify = true }: { error?: Error; notify?: boolean } = {}): void {
    if (this.#state === 'closed') return;
    const wasOpen = this.#state === 'open';
    this.#state = 'closed';
    this.#cancelTimer();
    this.#socket.close();
    for (const settle of this.#requests.values()) settle(new RelayRequestError('DISCONNECTED'));
    if (!wasOpen) this.#rejectOpened(error ?? new Error('relay unreachable'));
    else if (notify) this.#handlers.onClose(error);
  }
}

function parseMessage(data: string): RelayMessage | undefined {
  try {
    return relayMessageSchema.safeParse(JSON.parse(data)).data;
  } catch {
    // JSON이 아닙니다. 더 새 버전의 서버일 수 있어 무시합니다.
    return undefined;
  }
}

function withResolvers() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

// Node와 WebView에 모두 있는 기능만 선언합니다.
declare class WebSocket {
  constructor(url: string);
  binaryType: string;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  addEventListener(type: 'close' | 'error', listener: () => void): void;
  send(data: string | Uint8Array): void;
  close(): void;
}
declare class URL {
  constructor(value: string, base?: string);
  readonly href: string;
  readonly origin: string;
}
