import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type SecretName, type SecretStore, SecretStoreError } from '@tethercat/core';

/** Electron `safeStorage`에서 쓰는 부분입니다. Windows에서는 로그인한 계정만 풀 수 있습니다. */
export interface Encryption {
  isAsyncEncryptionAvailable(): Promise<boolean>;
  encryptStringAsync(plainText: string): Promise<Buffer>;
  decryptStringAsync(encrypted: Buffer): Promise<{ result: string; shouldReEncrypt: boolean }>;
}

/** 비밀 값을 암호화해 하나씩 파일로 둡니다. DB와 그 백업에는 들어가지 않습니다. */
export class FileSecretStore implements SecretStore {
  readonly #dir: string;
  readonly #encryption: Encryption;

  constructor(dir: string, encryption: Encryption) {
    this.#dir = dir;
    this.#encryption = encryption;
  }

  async get(name: SecretName): Promise<string | undefined> {
    const encrypted = await this.#read(name);
    if (!encrypted) return undefined;
    await this.#requireEncryption();
    let decrypted;
    try {
      decrypted = await this.#encryption.decryptStringAsync(encrypted);
    } catch {
      // 다른 계정에서 복사했거나 파일이 손상됐습니다.
      throw new SecretStoreError('unreadable');
    }
    if (decrypted.shouldReEncrypt) await this.set(name, decrypted.result);
    return decrypted.result;
  }

  async set(name: SecretName, value: string): Promise<void> {
    await this.#requireEncryption();
    const encrypted = await this.#encryption.encryptStringAsync(value);
    await mkdir(this.#dir, { recursive: true });
    // 쓰는 중에 꺼져도 이전 값이 남도록 다 쓴 뒤 바꿉니다.
    const temporary = `${this.#path(name)}.tmp`;
    await writeFile(temporary, encrypted);
    await rename(temporary, this.#path(name));
  }

  async delete(name: SecretName): Promise<void> {
    await rm(this.#path(name), { force: true });
  }

  #path(name: SecretName): string {
    return join(this.#dir, `${name}.bin`);
  }

  async #read(name: SecretName): Promise<Buffer | undefined> {
    try {
      return await readFile(this.#path(name));
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
      throw error;
    }
  }

  async #requireEncryption(): Promise<void> {
    if (!(await this.#encryption.isAsyncEncryptionAvailable())) {
      throw new SecretStoreError('unavailable');
    }
  }
}
