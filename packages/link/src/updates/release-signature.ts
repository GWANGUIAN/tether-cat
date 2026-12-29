import { ed25519 } from '@noble/curves/ed25519.js';
import { type Release, releaseSchema, type SignedRelease } from '@tethercat/protocol/relay';
import { bytesToHex, utf8ToBytes } from '../bytes.js';
import { verifySignature } from '../device-auth.js';

/**
 * 새 버전 정보를 서명합니다. 배포 스크립트만 씁니다. 설치 파일의 해시가 들어 있어 파일도 함께 지켜집니다.
 */
export function signRelease(release: Release, secretKey: Uint8Array): SignedRelease {
  const payload = JSON.stringify(releaseSchema.parse(release));
  return { payload, signature: bytesToHex(ed25519.sign(releaseMessage(payload), secretKey)) };
}

/** 우리가 서명한 정보가 아니거나 형식이 틀리면 `undefined`입니다. */
export function verifyRelease(
  { payload, signature }: SignedRelease,
  publicKey: Uint8Array,
): Release | undefined {
  if (!verifySignature(signature, releaseMessage(payload), publicKey)) return undefined;
  try {
    return releaseSchema.safeParse(JSON.parse(payload)).data;
  } catch {
    // JSON이 아닙니다.
    return undefined;
  }
}

/** `a`가 `b`보다 새 버전인지입니다. 이전 버전으로 되돌리는 업데이트를 막는 데 씁니다. */
export function isNewerVersion(a: string, b: string): boolean {
  const [left, right] = [a, b].map((version) => version.split('.').map(Number));
  for (const [i, part] of (left ?? []).entries()) {
    const other = right?.[i] ?? 0;
    if (part !== other) return part > other;
  }
  return false;
}

/** 서명 키를 다른 곳에 쓰더라도 서로 섞이지 않게 앞에 이름을 붙입니다. */
const releaseMessage = (payload: string) =>
  utf8ToBytes(JSON.stringify(['tethercat-release-v1', payload]));
