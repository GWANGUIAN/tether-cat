import { ed25519 } from '@noble/curves/ed25519.js';
import { hexToBytes, bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { KeyPair } from './bytes.js';

export { bytesToHex, hexToBytes };

/**
 * 중계 서버가 기기를 확인하는 서명입니다. 중계 서버도 이 파일만 import하므로
 * 암호화 코드를 참조하지 않습니다.
 */
export interface AuthContext {
  /** 중계 서버 주소의 origin. 다른 서버에서 받은 서명을 여기서 다시 쓰지 못하게 합니다. */
  relayOrigin: string;
  deviceId: string;
  /** `auth.challenge`의 `nonce` */
  nonce: string;
}

export function generateSigningKeys(): KeyPair {
  return ed25519.keygen();
}

/** `auth.proof`에 넣을 서명을 만듭니다. */
export function signAuthChallenge(context: AuthContext, secretKey: Uint8Array): string {
  return bytesToHex(ed25519.sign(authMessage(context), secretKey));
}

export function verifyAuthProof(
  context: AuthContext,
  signature: string,
  publicKey: Uint8Array,
): boolean {
  return verifySignature(signature, authMessage(context), publicKey);
}

/** 채팅 연결 없이 HTTP로 보내는 요청 하나입니다. */
export interface DeviceRequestContext {
  relayOrigin: string;
  /** 요청하는 주소. 다른 요청에 서명을 다시 쓰지 못하게 합니다. */
  path: string;
  pcDeviceId: string;
  deviceId: string;
  signedAt: number;
  /** 요청의 나머지 값입니다. 서명한 뒤에 바꾸지 못하게 합니다. */
  details: readonly string[];
}

export function signDeviceRequest(context: DeviceRequestContext, secretKey: Uint8Array): string {
  return bytesToHex(ed25519.sign(requestMessage(context), secretKey));
}

export function verifyDeviceRequest(
  context: DeviceRequestContext,
  signature: string,
  publicKey: Uint8Array,
): boolean {
  return verifySignature(signature, requestMessage(context), publicKey);
}

export function verifySignature(
  signature: string,
  message: Uint8Array,
  publicKey: Uint8Array,
): boolean {
  try {
    return ed25519.verify(hexToBytes(signature), message, publicKey);
  } catch {
    // 길이나 형식이 틀린 서명과 키입니다.
    return false;
  }
}

function requestMessage(context: DeviceRequestContext): Uint8Array {
  const { relayOrigin, path, pcDeviceId, deviceId, signedAt, details } = context;
  return utf8ToBytes(
    JSON.stringify([
      'tethercat-relay-request-v1',
      relayOrigin,
      path,
      pcDeviceId,
      deviceId,
      signedAt,
      ...details,
    ]),
  );
}

function authMessage({ relayOrigin, deviceId, nonce }: AuthContext): Uint8Array {
  // JSON 배열은 값의 경계가 분명해 서로 다른 입력이 같은 메시지가 되지 않습니다.
  return utf8ToBytes(JSON.stringify(['tethercat-relay-auth-v1', relayOrigin, deviceId, nonce]));
}
