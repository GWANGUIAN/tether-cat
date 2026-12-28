import { AppErrorException, createAppError, type ErrorCode } from '@tethercat/protocol';
import {
  PAIRING_LOOKUP_PATH,
  pairingLookupResponseSchema,
  PUSH_SUPPORT_PATH,
  type PushSupport,
  pushSupportSchema,
  REGISTER_PC_PATH,
} from '@tethercat/protocol/relay';
import { bytesToHex } from '../bytes.js';
import type { DeviceIdentity } from '../identity.js';

/** PC를 중계 서버에 처음 등록합니다. 같은 키로 다시 불러도 됩니다. 등록 키는 저장하지 않습니다. */
export async function registerPc(
  relayUrl: string,
  registrationKey: string,
  identity: DeviceIdentity,
): Promise<void> {
  const { status } = await post(
    relayUrl,
    REGISTER_PC_PATH,
    { deviceId: identity.deviceId, publicKey: bytesToHex(identity.signingKeys.publicKey) },
    { Authorization: `Bearer ${registrationKey}` },
  );
  if (status === 204) return;
  if (status === 401) throw failure('INVALID_INPUT', '등록 키가 맞지 않습니다.');
  if (status === 429) throw busy();
  throw failure('INTERNAL', '중계 서버에 PC를 등록하지 못했습니다.');
}

/** 8자리 코드로 PC를 찾습니다. */
export async function findPcByCode(relayUrl: string, code: string): Promise<string> {
  const { status, body } = await post(relayUrl, PAIRING_LOOKUP_PATH, { code });
  if (status === 429) throw busy();
  if (status === 400 || status === 404) {
    throw failure('PAIRING_FAILED', '코드가 맞지 않거나 유효 시간이 지났습니다.');
  }
  const parsed = pairingLookupResponseSchema.safeParse(body);
  if (!parsed.success) throw failure('INTERNAL', '중계 서버의 답을 이해하지 못했습니다.');
  return parsed.data.pcDeviceId;
}

/** 중계 서버가 보낼 수 있는 푸시입니다. 이전 버전의 서버면 보낼 수 있는 것이 없습니다. */
export async function readPushSupport(relayUrl: string): Promise<PushSupport> {
  const { status, body } = await call(relayUrl, PUSH_SUPPORT_PATH, { method: 'GET', headers: {} });
  if (status === 404) return { fcm: false };
  const parsed = pushSupportSchema.safeParse(body);
  if (!parsed.success) throw failure('INTERNAL', '중계 서버의 답을 이해하지 못했습니다.');
  return parsed.data;
}

function post(
  relayUrl: string,
  path: string,
  body: object,
  headers: Record<string, string> = {},
): Promise<HttpResult> {
  return call(relayUrl, path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

async function call(
  relayUrl: string,
  path: string,
  init: Parameters<typeof fetch>[1],
): Promise<HttpResult> {
  try {
    const response = await fetch(new URL(path, relayUrl.replace(/^ws/, 'http')).href, init);
    const text = await response.text();
    return { status: response.status, body: response.ok && text ? JSON.parse(text) : undefined };
  } catch {
    // 원래 오류에는 요청 주소가 들어 있을 수 있어 넘기지 않습니다.
    throw failure('PC_OFFLINE', '중계 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
  }
}

interface HttpResult {
  status: number;
  body: unknown;
}

const busy = () => failure('PAIRING_FAILED', '시도가 너무 많습니다. 5분 뒤에 다시 해 주세요.');

function failure(code: ErrorCode, message: string): AppErrorException {
  return new AppErrorException(createAppError(code, message));
}

// Node와 WebView에 모두 있는 기능만 선언합니다.
declare class URL {
  constructor(value: string, base: string);
  readonly href: string;
}
declare function fetch(
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
): Promise<{ status: number; ok: boolean; text(): Promise<string> }>;
