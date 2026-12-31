import {
  createDeviceIdentity,
  findPcByCode,
  pairWithCode,
  pairWithQr,
  parsePairingQr,
  RelayClient,
} from '@tethercat/link';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { PairingRecord } from './pairing-record.js';

/** 카메라로 읽은 글로 PC와 연결합니다. 실패하면 `AppErrorException`을 던집니다. */
export async function pairByQr(text: string, phoneName: string): Promise<PairingRecord> {
  const qr = parsePairingQr(text);
  if (!qr) {
    throw new AppErrorException(
      createAppError(
        'INVALID_INPUT',
        tr(
          '폰 연결용 QR이 아닙니다. PC의 폰 연결 화면을 찍어 주세요.',
          'This isn’t a phone connection QR. Scan the Connect phone screen on your PC.',
        ),
      ),
    );
  }
  const { relayUrl, pcDeviceId } = qr;
  const identity = createDeviceIdentity(phoneName);
  const { connect } = new RelayClient({ relayUrl, pcDeviceId, identity });
  return { relayUrl, identity, pc: await pairWithQr({ identity, qr, connect }) };
}

export interface CodePairingRequest {
  relayUrl: string;
  /** PC 화면의 숫자 8자리 */
  code: string;
  phoneName: string;
  /** 두 화면의 확인 숫자가 같다고 사용자가 답하면 `true`를 돌려줍니다. */
  confirmDigits: (request: { pcName: string; digits: string }) => Promise<boolean>;
}

/** PC 화면의 코드로 연결합니다. 실패하면 `AppErrorException`을 던집니다. */
export async function pairByCode({
  relayUrl,
  code,
  phoneName,
  confirmDigits,
}: CodePairingRequest): Promise<PairingRecord> {
  const pcDeviceId = await findPcByCode(relayUrl, code);
  const identity = createDeviceIdentity(phoneName);
  const { connect } = new RelayClient({ relayUrl, pcDeviceId, identity });
  const pc = await pairWithCode({ identity, code, pcDeviceId, connect, confirmDigits });
  return { relayUrl, identity, pc };
}
