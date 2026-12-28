import { concatBytes, fromBase64Url } from './encoding.js';

const RECORD_SIZE = 4096;
const P256 = { name: 'ECDH', namedCurve: 'P-256' };
const text = (value: string) => new TextEncoder().encode(value);

export interface PushKeys {
  /** 폰이 구독할 때 만든 공개 키 */
  p256dh: string;
  auth: string;
}

/** 시험에서 RFC의 예제와 비교할 때만 직접 넘깁니다. */
export interface PushEntropy {
  salt: Uint8Array<ArrayBuffer>;
  keyPair: CryptoKeyPair;
}

/** 푸시 서버가 읽지 못하게 폰의 공개 키로 암호화합니다(RFC 8291, `aes128gcm`). */
export async function encryptPush(
  plaintext: string,
  { p256dh, auth }: PushKeys,
  entropy?: PushEntropy,
): Promise<Uint8Array<ArrayBuffer>> {
  const { salt, keyPair } = entropy ?? (await createEntropy());
  const phoneKey = fromBase64Url(p256dh);
  const senderKey = await exportPublicKey(keyPair.publicKey);
  // `public`은 표준 이름입니다. Workers의 타입에는 `$public`으로 잘못 적혀 있습니다.
  const agreement = {
    name: 'ECDH',
    public: await crypto.subtle.importKey('raw', phoneKey, P256, false, []),
  };
  const shared = await crypto.subtle.deriveBits(agreement, keyPair.privateKey, 256);
  const secret = await hkdf(
    new Uint8Array(shared),
    fromBase64Url(auth),
    concatBytes(text('WebPush: info\0'), phoneKey, senderKey),
    32,
  );
  const key = await hkdf(secret, salt, text('Content-Encoding: aes128gcm\0'), 16);
  const iv = await hkdf(secret, salt, text('Content-Encoding: nonce\0'), 12);
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']),
    // 0x02는 마지막 조각이라는 표시입니다.
    concatBytes(text(plaintext), Uint8Array.of(2)),
  );
  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, RECORD_SIZE);
  return concatBytes(
    salt,
    recordSize,
    Uint8Array.of(senderKey.length),
    senderKey,
    new Uint8Array(sealed),
  );
}

async function createEntropy(): Promise<PushEntropy> {
  const keyPair = await crypto.subtle.generateKey(P256, true, ['deriveBits']);
  if (!('publicKey' in keyPair)) throw new Error('key pair expected');
  return { salt: crypto.getRandomValues(new Uint8Array(16)), keyPair };
}

async function exportPublicKey(key: CryptoKey): Promise<Uint8Array<ArrayBuffer>> {
  const raw = await crypto.subtle.exportKey('raw', key);
  if (!(raw instanceof ArrayBuffer)) throw new Error('raw key expected');
  return new Uint8Array(raw);
}

async function hkdf(
  secret: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  bytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const algorithm = { name: 'HKDF', hash: 'SHA-256', salt, info };
  return new Uint8Array(await crypto.subtle.deriveBits(algorithm, key, bytes * 8));
}
