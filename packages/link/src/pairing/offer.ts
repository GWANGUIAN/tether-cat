import type { Clock } from '../clock.js';
import { bytesToHex, equalBytes, hexBytes, randomBytes, utf8ToBytes } from '../bytes.js';
import { deviceIdSchema } from '@tethercat/protocol';
import { z } from 'zod';

export const OFFER_LIFETIME_MS = 5 * 60_000;
export const MAX_OFFER_FAILURES = 5;
const CODE_DIGITS = 8;

/** QR에 담는 내용입니다. `secret`은 중계 서버로 보내지 않습니다. */
export interface PairingQr {
  relayUrl: string;
  pcDeviceId: string;
  pcPublicKey: Uint8Array;
  secret: Uint8Array;
}

export type OfferStatus = 'active' | 'used' | 'expired' | 'cancelled' | 'too_many_failures';

/** 5분 동안 한 번만 쓸 수 있는 연결 제안입니다. */
export class PairingOffer {
  readonly kind: 'qr' | 'code';
  readonly expiresAt: number;
  /** QR의 32바이트 비밀 값. 코드 제안에서는 비어 있습니다. */
  readonly secret: Uint8Array;
  /** 8자리 코드. QR 제안에서는 비어 있습니다. */
  readonly code: string;
  readonly #clock: Clock;
  #closed: Exclude<OfferStatus, 'active' | 'expired'> | undefined;
  #failures = 0;

  constructor(kind: 'qr' | 'code', clock: Clock) {
    this.kind = kind;
    this.#clock = clock;
    this.expiresAt = clock.now() + OFFER_LIFETIME_MS;
    this.secret = kind === 'qr' ? randomBytes(32) : new Uint8Array();
    this.code = kind === 'code' ? randomCode() : '';
  }

  get status(): OfferStatus {
    if (this.#closed) return this.#closed;
    return this.#clock.now() < this.expiresAt ? 'active' : 'expired';
  }

  matchesCode(code: string): boolean {
    return this.kind === 'code' && equalBytes(utf8ToBytes(code), utf8ToBytes(this.code));
  }

  /** 쓸 수 있으면 바로 사용 처리합니다. 동시에 온 두 요청 중 하나만 성공합니다. */
  consume(): boolean {
    if (this.status !== 'active') return false;
    this.#closed = 'used';
    return true;
  }

  recordFailure(): void {
    if (this.status !== 'active') return;
    if (++this.#failures >= MAX_OFFER_FAILURES) this.#closed = 'too_many_failures';
  }

  cancel(): void {
    this.#closed ??= 'cancelled';
  }
}

export function encodePairingQr(qr: PairingQr): string {
  const params = new URLSearchParams({
    v: '1',
    r: qr.relayUrl,
    d: qr.pcDeviceId,
    k: bytesToHex(qr.pcPublicKey),
    s: bytesToHex(qr.secret),
  });
  return `tethercat://pair?${params.toString()}`;
}

const qrParamsSchema = z.object({
  v: z.literal('1'),
  r: z.url({ protocol: /^wss?$/ }).refine(isSafeRelayUrl),
  d: deviceIdSchema,
  k: hexBytes(32),
  s: hexBytes(32),
});

/** TetherCat의 QR이 아니거나 형식이 틀리면 `undefined`를 돌려줍니다. */
export function parsePairingQr(text: string): PairingQr | undefined {
  const query = /^tethercat:\/\/pair\?(.+)$/.exec(text)?.[1];
  if (query === undefined) return undefined;
  const parsed = qrParamsSchema.safeParse(Object.fromEntries(new URLSearchParams(query)));
  if (!parsed.success) return undefined;
  const { r, d, k, s } = parsed.data;
  return { relayUrl: r, pcDeviceId: d, pcPublicKey: k, secret: s };
}

/** 암호화하지 않는 연결은 개발용 로컬 서버에만 허용합니다. */
function isSafeRelayUrl(value: string): boolean {
  const url = new URL(value);
  return url.protocol === 'wss:' || ['localhost', '127.0.0.1'].includes(url.hostname);
}

function randomCode(): string {
  const bytes = randomBytes(8);
  const value = new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0);
  return (value % 10n ** BigInt(CODE_DIGITS)).toString().padStart(CODE_DIGITS, '0');
}

// Node, 브라우저, Workers에 모두 있는 기능만 선언합니다.
declare class URLSearchParams {
  constructor(init: string | Record<string, string>);
  [Symbol.iterator](): IterableIterator<[string, string]>;
  toString(): string;
}
declare class URL {
  constructor(value: string);
  readonly protocol: string;
  readonly hostname: string;
}
