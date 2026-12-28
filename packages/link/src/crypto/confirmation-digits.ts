import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, equalBytes, utf8ToBytes } from '../bytes.js';

/**
 * 코드로 연결할 때 사람이 비교하는 확인 숫자입니다. Bluetooth Secure Simple Pairing의
 * 숫자 비교와 같은 순서를 Noise 핸드셰이크 해시에 적용합니다(ADR 0004).
 */
export const CONFIRMATION_NONCE_BYTES = 32;

export function commitToNonce(handshakeHash: Uint8Array, nonce: Uint8Array): Uint8Array {
  return sha256(concatBytes(utf8ToBytes('tethercat-confirm-commit-v1'), handshakeHash, nonce));
}

export function matchesCommitment(
  commitment: Uint8Array,
  handshakeHash: Uint8Array,
  nonce: Uint8Array,
): boolean {
  return equalBytes(commitment, commitToNonce(handshakeHash, nonce));
}

export function confirmationDigits(
  handshakeHash: Uint8Array,
  phoneNonce: Uint8Array,
  pcNonce: Uint8Array,
): string {
  const bytes = hkdf(
    sha256,
    concatBytes(phoneNonce, pcNonce),
    handshakeHash,
    utf8ToBytes('tethercat-confirm-digits-v1'),
    8,
  );
  const value = new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0);
  return (value % 1_000_000n).toString().padStart(6, '0');
}
