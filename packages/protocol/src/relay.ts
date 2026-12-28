import { z } from 'zod';
import { bytesSchema, deviceIdSchema, uuidSchema } from './ids.js';

/**
 * 중계 서버가 보는 형식입니다. 채팅 내용의 형식은 여기서 import하지 않습니다.
 *
 * WebSocket에서 봉투는 바이너리, 중계 서버 자체 메시지는 JSON 문자열로 보냅니다.
 */
export { deviceIdSchema, type DeviceId } from './ids.js';

export const FRAME_VERSION = 1;

/** 암호문 하나의 최대 크기입니다. Noise 규격의 메시지 한도와 같습니다. */
export const MAX_CIPHERTEXT_BYTES = 65_535;

export const frameSchema = z.object({
  v: z.literal(FRAME_VERSION),
  /** 보낸 기기입니다. 중계 서버는 인증한 기기와 다르면 거부합니다. */
  from: deviceIdSchema,
  to: deviceIdSchema,
  /** 연결 세션 ID */
  sid: uuidSchema,
  /** 방향마다 0부터 1씩 늘어나는 재전송 방지 번호 */
  n: z.int().nonnegative(),
  ct: bytesSchema.refine((ct) => ct.length <= MAX_CIPHERTEXT_BYTES),
});
export type Frame = z.infer<typeof frameSchema>;
export type FrameHeader = Omit<Frame, 'ct'>;

const HEADER_BYTES = 1 + 16 * 3 + 8;
export const MAX_FRAME_BYTES = HEADER_BYTES + MAX_CIPHERTEXT_BYTES;

/** 봉투의 암호화되지 않은 부분입니다. 암호문을 인증할 때도 같은 값을 씁니다. */
export function encodeFrameHeader(header: FrameHeader): Uint8Array {
  const bytes = new Uint8Array(HEADER_BYTES);
  bytes[0] = header.v;
  bytes.set(uuidToBytes(header.from), 1);
  bytes.set(uuidToBytes(header.to), 17);
  bytes.set(uuidToBytes(header.sid), 33);
  new DataView(bytes.buffer).setBigUint64(49, BigInt(header.n));
  return bytes;
}

export function encodeFrame(frame: Frame): Uint8Array {
  const bytes = new Uint8Array(HEADER_BYTES + frame.ct.length);
  bytes.set(encodeFrameHeader(frame));
  bytes.set(frame.ct, HEADER_BYTES);
  return bytes;
}

/** 형식이 틀리면 `undefined`를 돌려줍니다. */
export function decodeFrame(bytes: Uint8Array): Frame | undefined {
  if (bytes.length < HEADER_BYTES || bytes.length > MAX_FRAME_BYTES) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parsed = frameSchema.safeParse({
    v: bytes[0],
    from: bytesToUuid(bytes.subarray(1, 17)),
    to: bytesToUuid(bytes.subarray(17, 33)),
    sid: bytesToUuid(bytes.subarray(33, 49)),
    n: Number(view.getBigUint64(49)),
    ct: bytes.slice(HEADER_BYTES),
  });
  return parsed.success ? parsed.data : undefined;
}

const hexString = (bytes: number) => z.string().regex(new RegExp(`^[0-9a-f]{${bytes * 2}}$`));

export const relayMessageSchema = z.discriminatedUnion('type', [
  /** 중계 서버 → 기기. 연결할 때마다 새로 만든 임의 값 */
  z.object({ type: z.literal('auth.challenge'), nonce: hexString(32) }),
  /** 기기 → 중계 서버. 서명은 `@tethercat/link/device-auth`로 만들고 확인합니다. */
  z.object({
    type: z.literal('auth.proof'),
    deviceId: deviceIdSchema,
    signature: hexString(64),
  }),
  z.object({ type: z.literal('presence'), deviceId: deviceIdSchema, online: z.boolean() }),
  /** 내용 없이 종류와 임의의 식별자만 보냅니다. */
  z.object({
    type: z.literal('push.request'),
    to: deviceIdSchema,
    kind: z.enum(['attention', 'done']),
    ref: uuidSchema,
  }),
  z.object({
    type: z.literal('error'),
    code: z.enum([
      'UNAUTHORIZED',
      'NOT_REGISTERED',
      'PEER_OFFLINE',
      'RATE_LIMITED',
      'INVALID_MESSAGE',
      'REPLACED',
    ]),
  }),
]);
export type RelayMessage = z.infer<typeof relayMessageSchema>;

function uuidToBytes(uuid: string): Uint8Array {
  const hex = uuid.replaceAll('-', '');
  return Uint8Array.from({ length: 16 }, (_, i) =>
    Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16),
  );
}

function bytesToUuid(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
