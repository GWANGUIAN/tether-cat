import { z } from 'zod';
import { bytesSchema, type DeviceId, deviceIdSchema, uuidSchema } from './ids.js';
import { languageSchema } from '@tethercat/i18n';

/**
 * 중계 서버가 보는 형식입니다. 채팅 내용의 형식은 여기서 import하지 않습니다.
 *
 * WebSocket에서 봉투는 바이너리, 중계 서버 자체 메시지는 JSON 문자열로 보냅니다.
 */
export { deviceIdSchema, type DeviceId } from './ids.js';
export * from './release.js';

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
const signingPublicKeySchema = hexString(32);

/** PC 화면에 보이는 8자리 코드입니다. 중계 서버는 PC를 찾는 데만 씁니다. */
export const pairingCodeSchema = z.string().regex(/^\d{8}$/);

/** 중계 서버가 폰을 새로 받아 주는 시간입니다. `link`의 연결 제안 유효 시간과 같습니다. */
export const PAIRING_WINDOW_MS = 5 * 60_000;

/**
 * 살아 있는지 확인하는 문자열입니다. 서버는 Durable Object를 깨우지 않고 답하므로 사용량에
 * 포함되지 않습니다.
 */
export const RELAY_PING = 'ping';
export const RELAY_PONG = 'pong';

export const relayErrorCodeSchema = z.enum([
  'UNAUTHORIZED',
  'NOT_REGISTERED',
  'PEER_OFFLINE',
  'RATE_LIMITED',
  'INVALID_MESSAGE',
  'REPLACED',
  /** 다른 PC가 같은 코드를 쓰고 있습니다. 새 코드를 만들어야 합니다. */
  'CODE_UNAVAILABLE',
  'DEVICE_LIMIT',
  /** 폰이 알림을 켜지 않았거나, 만료됐거나, 푸시 서버가 받지 않았습니다. */
  'PUSH_UNAVAILABLE',
]);
export type RelayErrorCode = z.infer<typeof relayErrorCodeSchema>;

/** 푸시로 알릴 일의 종류입니다. 화면의 문구는 종류로만 정합니다. */
export const pushKindSchema = z.enum(['attention', 'done', 'failed']);
export type PushKind = z.infer<typeof pushKindSchema>;

const base64Url = (bytes: number) =>
  z.string().regex(new RegExp(`^[A-Za-z0-9_-]{${Math.ceil((bytes * 4) / 3)}}$`));

/**
 * 구독 주소는 폰이 보내는 값이라 Apple의 푸시 서버만 허용합니다. 확인하지 않으면 중계 서버가 임의의
 * 주소를 부르게 됩니다.
 */
export function isApplePushEndpoint(value: string): boolean {
  // `URL`마다 해석이 다를 수 있는 글자(`@`, `\\`, `:`)는 정규식에서 모두 거부합니다.
  return /^https:\/\/(?:[a-z0-9-]+\.)+push\.apple\.com\/[A-Za-z0-9_\-./~%=]+$/.test(value);
}

/** 폰 하나로 푸시를 보낼 곳입니다. */
export const pushTargetSchema = z.discriminatedUnion('service', [
  z.object({ service: z.literal('fcm'), token: z.string().regex(/^[\w:%.~=-]{1,1024}$/) }),
  z.object({
    service: z.literal('webpush'),
    endpoint: z.string().max(1024).refine(isApplePushEndpoint),
    p256dh: base64Url(65),
    auth: base64Url(16),
    /** 알림 문구의 언어입니다. 1.3.0까지의 앱은 보내지 않으며, 그때는 한국어입니다. */
    language: languageSchema.optional(),
  }),
]);
export type PushTarget = z.infer<typeof pushTargetSchema>;

/** 폰 → 중계 서버. 자신의 푸시 주소를 등록하고 지웁니다. */
const phoneRelayRequestSchemas = [
  z.object({ type: z.literal('push.register'), id: uuidSchema, target: pushTargetSchema }),
  z.object({ type: z.literal('push.unregister'), id: uuidSchema }),
] as const;
export const phoneRelayRequestSchema = z.discriminatedUnion('type', phoneRelayRequestSchemas);
export type PhoneRelayRequest = z.infer<typeof phoneRelayRequestSchema>;

/** PC → 중계 서버. `id`가 같은 `ack`나 `error`로 답합니다. */
const relayRequestSchemas = [
  z.object({
    type: z.literal('device.register'),
    id: uuidSchema,
    deviceId: deviceIdSchema,
    publicKey: signingPublicKeySchema,
  }),
  /** 폰을 해제하고 연결을 바로 끊습니다. PC 자신의 ID면 등록 정보를 모두 지웁니다. */
  z.object({ type: z.literal('device.revoke'), id: uuidSchema, deviceId: deviceIdSchema }),
  /** 등록되지 않은 폰이 잠시 PC에 닿게 합니다. 코드 연결일 때만 `code`를 넣습니다. */
  z.object({
    type: z.literal('pairing.open'),
    id: uuidSchema,
    code: pairingCodeSchema.optional(),
  }),
  z.object({ type: z.literal('pairing.close'), id: uuidSchema }),
  /** 내용 없이 종류와 임의의 식별자만 보냅니다. */
  z.object({
    type: z.literal('push.request'),
    id: uuidSchema,
    to: deviceIdSchema,
    kind: pushKindSchema,
    ref: uuidSchema,
    /** 앱 아이콘에 표시할, 답을 기다리는 요청의 수입니다. */
    badge: z.int().min(0).max(99),
  }),
] as const;
export const relayRequestSchema = z.discriminatedUnion('type', relayRequestSchemas);
export type RelayRequest = z.infer<typeof relayRequestSchema>;

export const relayMessageSchema = z.discriminatedUnion('type', [
  /** 중계 서버 → 기기. 연결할 때마다 새로 만든 임의 값 */
  z.object({ type: z.literal('auth.challenge'), nonce: hexString(32) }),
  /** 기기 → 중계 서버. 서명은 `@tethercat/link/device-auth`로 만들고 확인합니다. */
  z.object({
    type: z.literal('auth.proof'),
    deviceId: deviceIdSchema,
    signature: hexString(64),
    /** 아직 등록되지 않은 폰만 넣습니다. 등록된 기기는 저장된 키로 확인합니다. */
    publicKey: signingPublicKeySchema.optional(),
  }),
  z.object({ type: z.literal('auth.ok') }),
  z.object({ type: z.literal('presence'), deviceId: deviceIdSchema, online: z.boolean() }),
  ...phoneRelayRequestSchemas,
  ...relayRequestSchemas,
  z.object({ type: z.literal('ack'), id: uuidSchema }),
  z.object({ type: z.literal('error'), code: relayErrorCodeSchema, id: uuidSchema.optional() }),
]);
export type RelayMessage = z.infer<typeof relayMessageSchema>;

/** `POST /v1/pcs`. 등록 키는 본문이 아니라 `Authorization: Bearer` 헤더에 넣습니다. */
export const registerPcRequestSchema = z.object({
  deviceId: deviceIdSchema,
  publicKey: signingPublicKeySchema,
});
/** `POST /v1/pairing/lookup` */
export const pairingLookupRequestSchema = z.object({ code: pairingCodeSchema });
export const pairingLookupResponseSchema = z.object({ pcDeviceId: deviceIdSchema });

/** `GET /v1/push`. 이 중계 서버가 보낼 수 있는 푸시입니다. 이전 버전의 서버에는 이 주소가 없습니다. */
export const pushSupportSchema = z.object({
  fcm: z.boolean(),
  /** 웹 푸시를 구독할 때 쓰는 공개 키입니다. */
  vapidPublicKey: base64Url(65).optional(),
});
export type PushSupport = z.infer<typeof pushSupportSchema>;

/** 기기가 WebSocket으로 접속하는 경로입니다. */
export const connectPath = (pcDeviceId: DeviceId) => `/v1/pcs/${pcDeviceId}/connect`;
export const REGISTER_PC_PATH = '/v1/pcs';
export const PAIRING_LOOKUP_PATH = '/v1/pairing/lookup';
export const PUSH_SUPPORT_PATH = '/v1/push';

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
