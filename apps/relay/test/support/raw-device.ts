import { createDeviceIdentity, createId, type DeviceIdentity } from '@tethercat/link';
import { bytesToHex, signAuthChallenge } from '@tethercat/link/device-auth';
import {
  connectPath,
  decodeFrame,
  encodeFrame,
  type Frame,
  type RelayMessage,
  relayMessageSchema,
} from '@tethercat/protocol/relay';

type Received = RelayMessage | { type: 'frame'; frame: Frame } | { type: 'closed' };

/** 규격을 일부러 어길 수 있는 접속입니다. 받은 것을 순서대로 하나씩 꺼내 확인합니다. */
export class RawDevice {
  readonly identity: DeviceIdentity;
  readonly #relayUrl: string;
  readonly #socket: WebSocket;
  readonly #inbox: Received[] = [];
  #wake: (() => void) | undefined;

  constructor(relayUrl: string, pcDeviceId: string, identity = createDeviceIdentity('시험 기기')) {
    this.identity = identity;
    this.#relayUrl = relayUrl;
    this.#socket = new WebSocket(relayUrl + connectPath(pcDeviceId));
    this.#socket.binaryType = 'arraybuffer';
    this.#socket.addEventListener('message', (event) => {
      const data: unknown = event.data;
      if (typeof data === 'string') {
        this.#push(relayMessageSchema.parse(JSON.parse(data)));
      } else if (data instanceof ArrayBuffer) {
        const frame = decodeFrame(new Uint8Array(data));
        if (frame) this.#push({ type: 'frame', frame });
      }
    });
    this.#socket.addEventListener('close', () => this.#push({ type: 'closed' }));
  }

  /** 다음에 받은 것을 꺼냅니다. */
  async next(timeoutMs = 5000): Promise<Received> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const received = this.#inbox.shift();
      if (received) return received;
      const left = deadline - Date.now();
      if (left <= 0) throw new Error('아무것도 받지 못했습니다.');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.#wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
  }

  /** 원하는 종류가 올 때까지 나머지를 건너뜁니다. */
  async until<T extends Received['type']>(type: T, timeoutMs?: number) {
    for (;;) {
      const received = await this.next(timeoutMs);
      if (isType(received, type)) return received;
    }
  }

  async authenticate(
    change: { relayOrigin?: string; nonce?: string; signer?: DeviceIdentity } = {},
  ): Promise<Received> {
    const { nonce } = await this.until('auth.challenge');
    const { deviceId, signingKeys } = this.identity;
    const context = { relayOrigin: this.#relayUrl, deviceId, nonce, ...change };
    this.sendText({
      type: 'auth.proof',
      deviceId,
      signature: signAuthChallenge(
        { relayOrigin: context.relayOrigin, deviceId, nonce: context.nonce },
        (change.signer ?? this.identity).signingKeys.secretKey,
      ),
      publicKey: bytesToHex(signingKeys.publicKey),
    });
    return this.next();
  }

  sendText(message: RelayMessage | string): void {
    this.#socket.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  sendBytes(bytes: Uint8Array<ArrayBuffer>): void {
    this.#socket.send(bytes);
  }

  sendFrame(to: string, change: Partial<Frame> = {}): Frame {
    const from = this.identity.deviceId;
    const ct = Uint8Array.of(1, 2, 3);
    const frame: Frame = { v: 1, from, to, sid: createId(), n: 0, ct, ...change };
    this.sendBytes(new Uint8Array(encodeFrame(frame)));
    return frame;
  }

  close(): void {
    this.#socket.close();
  }

  #push(received: Received): void {
    this.#inbox.push(received);
    this.#wake?.();
  }
}

function isType<T extends Received['type']>(
  received: Received,
  type: T,
): received is Extract<Received, { type: T }> {
  return received.type === type;
}
