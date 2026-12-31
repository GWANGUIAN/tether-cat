import { tr } from '@tethercat/i18n';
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
import { get, post } from './http.js';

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
  if (status === 401)
    throw failure(
      'INVALID_INPUT',
      tr('등록 키가 맞지 않습니다.', 'The registration key is incorrect.'),
    );
  if (status === 429) throw busy();
  throw failure(
    'INTERNAL',
    tr('중계 서버에 PC를 등록하지 못했습니다.', 'Couldn’t register your PC with the relay server.'),
  );
}

/** 8자리 코드로 PC를 찾습니다. */
export async function findPcByCode(relayUrl: string, code: string): Promise<string> {
  const { status, body } = await post(relayUrl, PAIRING_LOOKUP_PATH, { code });
  if (status === 429) throw busy();
  if (status === 400 || status === 404) {
    throw failure(
      'PAIRING_FAILED',
      tr('코드가 맞지 않거나 유효 시간이 지났습니다.', 'The code is wrong or has expired.'),
    );
  }
  const parsed = pairingLookupResponseSchema.safeParse(body);
  if (!parsed.success)
    throw failure(
      'INTERNAL',
      tr('중계 서버의 답을 이해하지 못했습니다.', 'Couldn’t read the reply from the relay server.'),
    );
  return parsed.data.pcDeviceId;
}

/** 중계 서버가 보낼 수 있는 푸시입니다. 이전 버전의 서버면 보낼 수 있는 것이 없습니다. */
export async function readPushSupport(relayUrl: string): Promise<PushSupport> {
  const { status, body } = await get(relayUrl, PUSH_SUPPORT_PATH);
  if (status === 404) return { fcm: false };
  const parsed = pushSupportSchema.safeParse(body);
  if (!parsed.success)
    throw failure(
      'INTERNAL',
      tr('중계 서버의 답을 이해하지 못했습니다.', 'Couldn’t read the reply from the relay server.'),
    );
  return parsed.data;
}

const busy = () =>
  failure(
    'PAIRING_FAILED',
    tr(
      '시도가 너무 많습니다. 5분 뒤에 다시 해 주세요.',
      'Too many attempts. Try again in 5 minutes.',
    ),
  );

function failure(code: ErrorCode, message: string): AppErrorException {
  return new AppErrorException(createAppError(code, message));
}
