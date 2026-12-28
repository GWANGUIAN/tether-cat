import { encodeFrameHeader, FRAME_VERSION, type Frame } from '@tethercat/protocol/relay';
import { concatBytes, utf8ToBytes } from './bytes.js';
import { NoiseHandshake, type NoiseOptions, type NoiseResult } from './crypto/noise.js';
import { LinkSecurityError } from './security-error.js';

/** 첫 메시지의 첫 바이트입니다. PC가 어떤 연결인지 구분하며 핸드셰이크로 보호됩니다. */
const purposeCodes = { reconnect: 1, qr: 2, code: 3 } as const;
export type LinkPurpose = keyof typeof purposeCodes;
const patterns = { reconnect: 'IK', qr: 'XKpsk3', code: 'XX' } as const;

const recordTypes = { end: 0, more: 1, ping: 2, pong: 3 } as const;

/** Noise 메시지 한도에서 인증 태그와 기록 종류를 뺀 크기 */
const MAX_PART_BYTES = 65_535 - 16 - 1;
/** 나눠 받은 메시지를 합친 크기의 한도입니다. 더 큰 내용은 `file.read`로 나눠 받습니다. */
export const MAX_MESSAGE_BYTES = 8 * 1024 * 1024;

export type ChannelInput =
  | { kind: 'handshake'; payload: Uint8Array }
  | { kind: 'message'; bytes: Uint8Array }
  | { kind: 'ping' }
  | { kind: 'pong' }
  /** 메시지의 일부만 도착함 */
  | { kind: 'partial' }
  /** 이미 받은 번호라 버림 */
  | { kind: 'replayed' };

export interface SecureChannelOptions extends Pick<
  NoiseOptions,
  'role' | 'staticKeys' | 'remotePublicKey' | 'psk'
> {
  purpose: LinkPurpose;
  localId: string;
  remoteId: string;
  sid: string;
  send: (frame: Frame) => void;
}

/**
 * 이 연결을 더 쓸 수 없으니 새로 연결하라는 알림입니다. 키가 없어도 보내야 하므로 인증하지
 * 않습니다. 중계 서버가 위조해도 연결을 끊는 것 이상은 할 수 없습니다.
 */
export function createResetFrame(received: Frame): Frame {
  return {
    v: FRAME_VERSION,
    from: received.to,
    to: received.from,
    sid: received.sid,
    n: 0,
    ct: new Uint8Array(),
  };
}

export function isResetFrame(frame: Frame): boolean {
  return frame.ct.length === 0;
}

/** 첫 봉투에서 연결 종류를 읽습니다. 아직 인증되지 않은 값입니다. */
export function readPurpose(frame: Frame): LinkPurpose | undefined {
  switch (frame.ct[0]) {
    case purposeCodes.reconnect:
      return 'reconnect';
    case purposeCodes.qr:
      return 'qr';
    case purposeCodes.code:
      return 'code';
    case undefined:
    default:
      return undefined;
  }
}

/**
 * 연결 세션 하나의 암호화와 재전송 방지를 맡습니다. `LinkSecurityError`가 나면
 * 더 쓰지 않고 새 세션으로 다시 연결해야 합니다.
 */
export class SecureChannel {
  readonly sid: string;
  readonly remoteId: string;
  readonly #options: SecureChannelOptions;
  readonly #noise: NoiseHandshake;
  #sent = 0;
  #received = 0;
  #parts: Uint8Array[] = [];
  #partBytes = 0;
  #failed = false;

  constructor(options: SecureChannelOptions) {
    this.#options = options;
    this.sid = options.sid;
    this.remoteId = options.remoteId;
    const { role, localId, remoteId, purpose, sid } = options;
    const [initiator, responder] = role === 'initiator' ? [localId, remoteId] : [remoteId, localId];
    this.#noise = new NoiseHandshake({
      ...options,
      pattern: patterns[purpose],
      prologue: utf8ToBytes(
        JSON.stringify(['tethercat-link-v1', FRAME_VERSION, purpose, initiator, responder, sid]),
      ),
    });
  }

  /** 핸드셰이크가 끝난 뒤에만 있습니다. */
  get established(): NoiseResult | undefined {
    return this.#noise.result;
  }

  sendHandshake(payload: Uint8Array): void {
    const message = this.#noise.write(payload);
    const isFirst = this.#options.role === 'initiator' && this.#sent === 0;
    this.#sendFrame(() =>
      isFirst ? concatBytes(Uint8Array.of(purposeCodes[this.#options.purpose]), message) : message,
    );
  }

  sendMessage(bytes: Uint8Array): void {
    if (bytes.length > MAX_MESSAGE_BYTES) throw new LinkSecurityError('too_large');
    let offset = 0;
    while (bytes.length - offset > MAX_PART_BYTES) {
      this.#sendRecord('more', bytes.subarray(offset, (offset += MAX_PART_BYTES)));
    }
    this.#sendRecord('end', bytes.subarray(offset));
  }

  sendPing(): void {
    this.#sendRecord('ping');
  }

  sendPong(): void {
    this.#sendRecord('pong');
  }

  receive(frame: Frame): ChannelInput {
    if (this.#failed) throw new LinkSecurityError('out_of_order');
    if (isResetFrame(frame)) throw new LinkSecurityError('reset');
    if (frame.n < this.#received) return { kind: 'replayed' };
    try {
      if (frame.n > this.#received) throw new LinkSecurityError('out_of_order');
      const input = this.#open(frame);
      this.#received++;
      return input;
    } catch (error) {
      this.#failed = true;
      throw error;
    }
  }

  #open(frame: Frame): ChannelInput {
    const { established } = this;
    if (!established) {
      const isFirst = this.#options.role === 'responder' && this.#received === 0;
      return {
        kind: 'handshake',
        payload: this.#noise.read(isFirst ? frame.ct.subarray(1) : frame.ct),
      };
    }
    const record = established.decrypt(frame.ct, encodeFrameHeader(frame));
    const body = record.subarray(1);
    switch (record[0]) {
      case recordTypes.ping:
        return { kind: 'ping' };
      case recordTypes.pong:
        return { kind: 'pong' };
      case recordTypes.more:
        this.#addPart(body);
        return { kind: 'partial' };
      case recordTypes.end: {
        this.#addPart(body);
        const bytes = concatBytes(...this.#parts);
        this.#parts = [];
        this.#partBytes = 0;
        return { kind: 'message', bytes };
      }
      case undefined:
      default:
        throw new LinkSecurityError('malformed');
    }
  }

  #addPart(part: Uint8Array): void {
    this.#partBytes += part.length;
    if (this.#partBytes > MAX_MESSAGE_BYTES) throw new LinkSecurityError('too_large');
    this.#parts.push(part);
  }

  #sendRecord(type: keyof typeof recordTypes, body: Uint8Array = new Uint8Array()): void {
    const { established } = this;
    if (!established) throw new Error('핸드셰이크가 끝나지 않았습니다.');
    const record = concatBytes(Uint8Array.of(recordTypes[type]), body);
    this.#sendFrame((header) => established.encrypt(record, encodeFrameHeader(header)));
  }

  #sendFrame(encrypt: (header: Omit<Frame, 'ct'>) => Uint8Array): void {
    const { localId, remoteId, sid, send } = this.#options;
    const header = {
      v: FRAME_VERSION,
      from: localId,
      to: remoteId,
      sid,
      n: this.#sent++,
    } as const;
    send({ ...header, ct: encrypt(header) });
  }
}
