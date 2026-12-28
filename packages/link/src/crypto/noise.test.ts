import { x25519 } from '@noble/curves/ed25519.js';
import { hexToBytes } from '@noble/hashes/utils.js';
import { describe, expect, it } from 'vitest';
import { bytesToHex, randomBytes, utf8ToBytes } from '../bytes.js';
import { LinkSecurityError } from '../security-error.js';
// 출처: https://github.com/mcginty/snow/tree/main/tests/vectors/cacophony.txt
import vectors from './cacophony-vectors.json' with { type: 'json' };
import {
  generateNoiseKeys,
  NoiseHandshake,
  type NoiseOptions,
  type NoisePattern,
} from './noise.js';

const patterns: NoisePattern[] = ['XKpsk3', 'XX', 'IK'];
const empty = new Uint8Array();

const keysFrom = (secret: string) => ({
  secretKey: hexToBytes(secret),
  publicKey: x25519.getPublicKey(hexToBytes(secret)),
});

describe('공개 테스트 벡터', () => {
  it.each(patterns)('%s의 모든 메시지와 핸드셰이크 해시가 같다', (pattern) => {
    const vector = vectors.find((v) => v.protocol_name.startsWith(`Noise_${pattern}_`));
    if (!vector) throw new Error('벡터가 없습니다.');
    const psk = vector.init_psks?.[0];
    const common = { pattern, ...(psk !== undefined && { psk: hexToBytes(psk) }) };
    const initiator = new NoiseHandshake({
      ...common,
      role: 'initiator',
      prologue: hexToBytes(vector.init_prologue),
      staticKeys: keysFrom(vector.init_static),
      ephemeralKeysForTest: keysFrom(vector.init_ephemeral),
      ...(vector.init_remote_static !== undefined && {
        remotePublicKey: hexToBytes(vector.init_remote_static),
      }),
    });
    const responder = new NoiseHandshake({
      ...common,
      role: 'responder',
      prologue: hexToBytes(vector.resp_prologue),
      staticKeys: keysFrom(vector.resp_static),
      ephemeralKeysForTest: keysFrom(vector.resp_ephemeral),
    });

    for (const [i, message] of vector.messages.entries()) {
      const [sender, receiver] = i % 2 === 0 ? [initiator, responder] : [responder, initiator];
      const payload = hexToBytes(message.payload);
      const ciphertext = sender.result?.encrypt(payload) ?? sender.write(payload);
      expect(bytesToHex(ciphertext)).toBe(message.ciphertext);
      const opened = receiver.result?.decrypt(ciphertext) ?? receiver.read(ciphertext);
      expect(bytesToHex(opened)).toBe(message.payload);
    }
    for (const side of [initiator, responder]) {
      expect(bytesToHex(side.result?.handshakeHash ?? empty)).toBe(vector.handshake_hash);
    }
  });
});

function pair(
  pattern: NoisePattern,
  phone: Partial<NoiseOptions> = {},
  pc: Partial<NoiseOptions> = {},
) {
  const pcKeys = pc.staticKeys ?? generateNoiseKeys();
  const psk = randomBytes(32);
  const common = { pattern, prologue: empty, ...(pattern === 'XKpsk3' && { psk }) };
  return {
    phone: new NoiseHandshake({
      ...common,
      role: 'initiator',
      staticKeys: generateNoiseKeys(),
      ...(pattern !== 'XX' && { remotePublicKey: pcKeys.publicKey }),
      ...phone,
    }),
    pc: new NoiseHandshake({ ...common, role: 'responder', staticKeys: pcKeys, ...pc }),
  };
}

function run({ phone, pc }: ReturnType<typeof pair>, change = (m: Uint8Array, _i: number) => m) {
  for (let i = 0; !(phone.result && pc.result); i++) {
    const [sender, receiver] = i % 2 === 0 ? [phone, pc] : [pc, phone];
    receiver.read(change(sender.write(utf8ToBytes('내용')), i));
  }
}

describe.each(patterns)('%s 핸드셰이크', (pattern) => {
  const messageCount = pattern === 'IK' ? 2 : 3;

  it.each(Array.from({ length: messageCount }, (_, i) => i))(
    '%i번째 메시지를 한 비트만 바꿔도 끝나지 않는다',
    (target) => {
      for (const position of [0, 0.5, 0.999]) {
        const sides = pair(pattern);
        expect(() => {
          run(sides, (message, i) => {
            if (i !== target) return message;
            const at = Math.floor(message.length * position);
            return message.with(at, (message[at] ?? 0) ^ 1);
          });
        }).toThrow(LinkSecurityError);
      }
    },
  );

  it('공개 정보가 다르면 실패한다', () => {
    expect(() => run(pair(pattern, { prologue: utf8ToBytes('다름') }))).toThrow(LinkSecurityError);
  });

  it('잘린 메시지와 빈 메시지를 거부한다', () => {
    for (const cut of [0, 1, 31]) {
      const { phone, pc } = pair(pattern);
      expect(() => {
        pc.read(phone.write(empty).slice(0, cut));
        phone.read(pc.write(empty));
      }).toThrow(LinkSecurityError);
    }
  });

  it('차례가 아닌 메시지를 거부한다', () => {
    const { phone, pc } = pair(pattern);
    const first = phone.write(empty);
    pc.read(first);
    expect(() => pc.read(first)).toThrow('out_of_order');
  });
});

describe('잘못된 키', () => {
  it.each<NoisePattern>(['XKpsk3', 'IK'])('%s: PC의 공개 키가 다르면 실패한다', (pattern) => {
    const sides = pair(pattern, { remotePublicKey: generateNoiseKeys().publicKey });
    expect(() => run(sides)).toThrow(LinkSecurityError);
  });

  it('QR의 비밀 값이 다르면 PC가 마지막 메시지에서 거부한다', () => {
    const { phone, pc } = pair('XKpsk3', { psk: randomBytes(32) });
    pc.read(phone.write(empty));
    // psk는 마지막 메시지에만 쓰이지만 psk 패턴은 임시 키도 섞으므로 여기까지는 통과합니다.
    phone.read(pc.write(empty));
    expect(() => pc.read(phone.write(empty))).toThrow(LinkSecurityError);
    expect(pc.result).toBeUndefined();
  });

  it('공유 값이 0이 되는 약한 공개 키를 거부한다', () => {
    const { pc } = pair('XX');
    pc.read(new Uint8Array(32));
    expect(() => pc.write(empty)).toThrow(LinkSecurityError);
  });
});
