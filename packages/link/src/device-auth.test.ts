import { describe, expect, it } from 'vitest';
import { bytesToHex, createId, randomBytes } from './bytes.js';
import {
  type AuthContext,
  generateSigningKeys,
  signAuthChallenge,
  verifyAuthProof,
} from './device-auth.js';

const keys = generateSigningKeys();
const context: AuthContext = {
  relayOrigin: 'wss://relay.example.com',
  deviceId: createId(),
  nonce: bytesToHex(randomBytes(32)),
};
const signature = signAuthChallenge(context, keys.secretKey);

describe('기기 서명', () => {
  it('맞는 서명을 확인한다', () => {
    expect(verifyAuthProof(context, signature, keys.publicKey)).toBe(true);
  });

  it.each<[string, Partial<AuthContext>]>([
    ['다른 서버', { relayOrigin: 'wss://evil.example.com' }],
    ['다른 기기', { deviceId: createId() }],
    ['이전 연결의 값', { nonce: bytesToHex(randomBytes(32)) }],
  ])('%s에서는 거부한다', (_, change) => {
    expect(verifyAuthProof({ ...context, ...change }, signature, keys.publicKey)).toBe(false);
  });

  it('다른 키와 형식이 틀린 값을 거부한다', () => {
    expect(verifyAuthProof(context, signature, generateSigningKeys().publicKey)).toBe(false);
    expect(verifyAuthProof(context, '', keys.publicKey)).toBe(false);
    expect(verifyAuthProof(context, 'zz', keys.publicKey)).toBe(false);
    expect(verifyAuthProof(context, signature, new Uint8Array(3))).toBe(false);
  });
});
