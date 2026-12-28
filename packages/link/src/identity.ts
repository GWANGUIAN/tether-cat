import type { KeyPair } from './bytes.js';
import { createId } from './bytes.js';
import { generateNoiseKeys } from './crypto/noise.js';
import { generateSigningKeys } from './device-auth.js';

/** 기기의 고정 신원입니다. 비밀 키는 앱이 `safeStorage`나 Keystore로 보호해 보관합니다. */
export interface DeviceIdentity {
  deviceId: string;
  /** 상대 화면에 보일 이름 */
  name: string;
  /** 폰과 PC 사이의 암호화 */
  linkKeys: KeyPair;
  /** 중계 서버 인증 */
  signingKeys: KeyPair;
}

export function createDeviceIdentity(name: string): DeviceIdentity {
  return {
    deviceId: createId(),
    name,
    linkKeys: generateNoiseKeys(),
    signingKeys: generateSigningKeys(),
  };
}

/** PC가 등록해 두는 폰의 정보입니다. */
export interface PairedPhone {
  deviceId: string;
  name: string;
  linkPublicKey: Uint8Array;
  signingPublicKey: Uint8Array;
}

/** 폰이 저장하는 PC의 정보입니다. */
export interface PairedPc {
  deviceId: string;
  name: string;
  linkPublicKey: Uint8Array;
}
