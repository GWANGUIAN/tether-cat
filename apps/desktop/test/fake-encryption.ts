import type { Encryption } from '../src/main/adapters/secrets/file-secret-store.js';

const flip = (bytes: Buffer) => Buffer.from(bytes.map((byte) => byte ^ 0x5a));

/** 되돌릴 수 있게 글자만 바꿉니다. 파일에 평문이 남는지 확인하는 데 씁니다. */
export class FakeEncryption implements Encryption {
  available = true;
  broken = false;

  isAsyncEncryptionAvailable = async () => this.available;
  /** 사용자가 키체인 접근을 거부한 상태입니다. */
  denied = false;

  encryptStringAsync = async (plainText: string) => {
    if (this.denied) throw new Error('encrypt failed');
    return flip(Buffer.from(plainText));
  };
  decryptStringAsync = async (encrypted: Buffer) => {
    if (this.broken || this.denied) throw new Error('decrypt failed');
    return { result: flip(encrypted).toString(), shouldReEncrypt: false };
  };
}
