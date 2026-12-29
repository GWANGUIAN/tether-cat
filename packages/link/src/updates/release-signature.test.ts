import { ed25519 } from '@noble/curves/ed25519.js';
import type { Release } from '@tethercat/protocol/relay';
import { describe, expect, it } from 'vitest';
import { isNewerVersion, signRelease, verifyRelease } from './release-signature.js';

const { secretKey, publicKey } = ed25519.keygen();
const file = { name: 'app.exe', size: 1, sha256: 'a'.repeat(64) };
const release: Release = {
  version: '1.0.0',
  protocolVersion: '7.0',
  releasedAt: 1,
  notes: '',
  files: { windows: file, android: file },
};

describe('업데이트 서명', () => {
  it('서명한 정보를 그대로 읽는다', () => {
    expect(verifyRelease(signRelease(release, secretKey), publicKey)).toEqual(release);
  });

  it('내용이나 키가 다르면 거부한다', () => {
    const signed = signRelease(release, secretKey);
    const changed = { ...signed, payload: signed.payload.replace('1.0.0', '9.0.0') };
    expect(verifyRelease(changed, publicKey)).toBeUndefined();
    expect(verifyRelease(signed, ed25519.keygen().publicKey)).toBeUndefined();
  });
});

describe('버전 비교', () => {
  it.each([
    ['1.0.1', '1.0.0', true],
    ['1.10.0', '1.9.9', true],
    ['2.0.0', '1.99.99', true],
    ['1.0.0', '1.0.0', false],
    ['1.9.9', '1.10.0', false],
  ])('%s은 %s보다 새 버전: %s', (a, b, expected) => {
    expect(isNewerVersion(a, b)).toBe(expected);
  });
});
