import { chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { type Algorithms, Handshake, type Nonce, type TransportState } from 'salty-crypto';
import type { KeyPair } from '../bytes.js';
import { LinkSecurityError } from '../security-error.js';

const KEY_BYTES = 32;
const TAG_BYTES = 16;

/** 라이브러리의 `Hash` 형식이 생성자를 요구하지만 Noise 절차에서는 `digest`만 씁니다. */
class Sha256 {
  static readonly NAME = 'SHA256';
  static readonly KEYBYTES = 0;
  static readonly OUTBYTES = 32;
  static readonly BLOCKLEN = 64;
  static readonly digest = (input: Uint8Array): Uint8Array => sha256(input);
  readonly update = unsupported;
  readonly final = unsupported;
}

/** Noise 절차는 salty-crypto가, 암호 함수는 감사받은 noble이 맡습니다(ADR 0004). */
const algorithms: Algorithms = {
  dh: {
    NAME: '25519',
    DHLEN: KEY_BYTES,
    generateKeypair: () => toSaltyKeys(x25519.keygen()),
    dh: (keys, publicKey) => x25519.getSharedSecret(keys.secret, publicKey),
  },
  aead: {
    NAME: 'ChaChaPoly',
    KEYBYTES: KEY_BYTES,
    NONCEBYTES: 12,
    TAGBYTES: TAG_BYTES,
    encrypt: (plaintext, key, nonce, ad) =>
      chacha20poly1305(keyBytes(key), nonceBytes(nonce), ad).encrypt(plaintext),
    decrypt: (ciphertext, key, nonce, ad) =>
      chacha20poly1305(keyBytes(key), nonceBytes(nonce), ad).decrypt(ciphertext),
    encrypt_detached: unsupported,
    decrypt_detached: unsupported,
  },
  hash: Sha256,
};

export function generateNoiseKeys(): KeyPair {
  return x25519.keygen();
}

export type NoisePattern = 'XKpsk3' | 'XX' | 'IK';

export interface NoiseOptions {
  pattern: NoisePattern;
  role: 'initiator' | 'responder';
  /** 양쪽이 같아야 하는 공개 정보입니다. 다르면 핸드셰이크가 실패합니다. */
  prologue: Uint8Array;
  staticKeys: KeyPair;
  remotePublicKey?: Uint8Array;
  psk?: Uint8Array;
  /** 공개된 테스트 벡터를 확인할 때만 씁니다. */
  ephemeralKeysForTest?: KeyPair;
}

export interface NoiseResult {
  /** 주고받은 키와 내용 전체에 묶인 값입니다. 중간자가 있으면 양쪽이 달라집니다. */
  handshakeHash: Uint8Array;
  remotePublicKey: Uint8Array;
  /** 순서대로만 호출해야 합니다. */
  encrypt(plaintext: Uint8Array, associatedData?: Uint8Array): Uint8Array;
  /** 실패하면 `LinkSecurityError`를 던집니다. */
  decrypt(ciphertext: Uint8Array, associatedData?: Uint8Array): Uint8Array;
}

export class NoiseHandshake {
  readonly #handshake: Handshake;
  readonly #isInitiator: boolean;
  #result: NoiseResult | undefined;

  constructor(options: NoiseOptions) {
    this.#isInitiator = options.role === 'initiator';
    this.#handshake = new Handshake(algorithms, options.pattern, options.role, {
      prologue: options.prologue,
      staticKeypair: toSaltyKeys(options.staticKeys),
      ...(options.remotePublicKey && { remoteStaticPublicKey: options.remotePublicKey }),
      ...(options.psk && { preSharedKeys: [options.psk] }),
      ...(options.ephemeralKeysForTest && {
        pregeneratedEphemeralKeypair: toSaltyKeys(options.ephemeralKeysForTest),
      }),
    });
  }

  /** 핸드셰이크가 끝나기 전에는 `undefined`입니다. */
  get result(): NoiseResult | undefined {
    return this.#result;
  }

  /** 상대가 보낸 키가 잘못됐으면 `LinkSecurityError`를 던집니다. */
  write(payload: Uint8Array): Uint8Array {
    if (!this.#isMyTurn()) throw new Error('핸드셰이크 메시지를 보낼 차례가 아닙니다.');
    // 앞서 받은 상대의 임시 키가 잘못됐다면 여기서 키를 계산할 때 드러납니다.
    return orAuthenticationFailure(() => {
      const { packet, finished } = this.#handshake.writeMessage(payload);
      this.#finish(finished);
      return packet;
    });
  }

  read(message: Uint8Array): Uint8Array {
    // 라이브러리는 차례를 확인하지 않으므로 여기서 막습니다.
    if (this.#result || this.#isMyTurn()) throw new LinkSecurityError('out_of_order');
    return orAuthenticationFailure(() => {
      const { message: payload, finished } = this.#handshake.readMessage(message);
      this.#finish(finished);
      return payload;
    });
  }

  #isMyTurn(): boolean {
    return (this.#handshake.stepIndex % 2 === 0) === this.#isInitiator;
  }

  #finish(transport: TransportState | null): void {
    if (!transport) return;
    const { handshakeHash, remoteStaticPublicKey } = this.#handshake;
    if (!remoteStaticPublicKey) throw new Error('상대의 고정 키가 없는 패턴입니다.');
    this.#result = {
      handshakeHash,
      remotePublicKey: remoteStaticPublicKey,
      encrypt: (plaintext, ad) => transport.send.encrypt(plaintext, ad),
      decrypt: (ciphertext, ad) =>
        orAuthenticationFailure(() => transport.recv.decrypt(ciphertext, ad)),
    };
  }
}

function orAuthenticationFailure<T>(run: () => T): T {
  try {
    return run();
  } catch {
    // 원래 오류는 어느 단계에서 틀렸는지 알려 줄 뿐 대응이 같으므로 하나로 합칩니다.
    throw new LinkSecurityError('authentication_failed');
  }
}

function toSaltyKeys(keys: KeyPair): { public: Uint8Array; secret: Uint8Array } {
  return { public: keys.publicKey, secret: keys.secretKey };
}

function keyBytes(key: DataView): Uint8Array {
  return new Uint8Array(key.buffer, key.byteOffset, key.byteLength);
}

/** Noise 규격: 0으로 채운 4바이트 뒤에 리틀 엔디언 64비트 번호 */
function nonceBytes(nonce: Nonce): Uint8Array {
  const bytes = new Uint8Array(12);
  const view = new DataView(bytes.buffer);
  view.setUint32(4, nonce.lo >>> 0, true);
  view.setUint32(8, nonce.hi >>> 0, true);
  return bytes;
}

function unsupported(): never {
  throw new Error('Noise 절차에서 쓰지 않는 함수입니다.');
}
