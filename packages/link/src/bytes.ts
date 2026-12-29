import {
  bytesToHex,
  concatBytes,
  hexToBytes,
  randomBytes,
  utf8ToBytes,
} from '@noble/hashes/utils.js';
import { z } from 'zod';

export { bytesToHex, concatBytes, hexToBytes, randomBytes, utf8ToBytes };

export interface KeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

/** 길이가 정해진 16진수 문자열을 바이트로 읽습니다. */
export const hexBytes = (length: number) =>
  z
    .string()
    .regex(new RegExp(`^[0-9a-f]{${length * 2}}$`))
    .transform((value) => hexToBytes(value));

/** 비교 시간으로 값을 추측할 수 없게 끝까지 비교합니다. */
export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (const [i, byte] of a.entries()) difference |= byte ^ (b[i] ?? 0);
  return difference === 0;
}

/** UUID v4입니다. `crypto.randomUUID`는 보안 연결이 아닌 WebView에서 없을 수 있어 쓰지 않습니다. */
export function createId(): string {
  const bytes = randomBytes(16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  return bytesToHex(bytes).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
