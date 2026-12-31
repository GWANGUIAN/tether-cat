import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { type FileHandle, open } from 'node:fs/promises';
import { tr } from '@tethercat/protocol';
import { backupError, unreadableBackup } from './backup-error.js';

/*
 * 백업 파일의 형식입니다: 표시 8바이트, 소금 16바이트, 이어서 암호화한 조각들.
 * 조각마다 번호와 마지막인지를 nonce에 넣어, 순서를 바꾸거나 뒤를 잘라 내면 열리지 않습니다.
 * 키는 파일마다 새로 만들므로 nonce가 겹치지 않습니다.
 */
const MAGIC = Buffer.from('TCBKUP01', 'latin1');
const SALT_BYTES = 16;
const HEADER_BYTES = MAGIC.length + SALT_BYTES;
const CHUNK_BYTES = 1024 * 1024;
const TAG_BYTES = 16;
const SEALED_BYTES = CHUNK_BYTES + TAG_BYTES;
const CIPHER = 'aes-256-gcm';
/** 암호를 하나 시험하는 데 메모리 128MB가 듭니다. */
const KEY_COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // 같은 글자도 입력기에 따라 다르게 저장될 수 있어 하나로 맞춥니다.
    scrypt(password.normalize('NFKC'), salt, 32, KEY_COST, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

function nonceOf(index: number, isLast: boolean): Buffer {
  const nonce = Buffer.alloc(12);
  nonce.writeUInt32BE(index, 7);
  nonce.writeUInt8(isLast ? 1 : 0, 11);
  return nonce;
}

/** 새 파일에만 씁니다. */
export async function writeEncrypted(
  path: string,
  password: string,
  source: AsyncIterable<Uint8Array>,
): Promise<void> {
  const salt = randomBytes(SALT_BYTES);
  const header = Buffer.concat([MAGIC, salt]);
  const key = await deriveKey(password, salt);
  const file = await open(path, 'wx');
  try {
    await file.writeFile(header);
    let index = 0;
    const seal = async (chunk: Buffer, isLast: boolean) => {
      const cipher = createCipheriv(CIPHER, key, nonceOf(index++, isLast)).setAAD(header);
      await file.writeFile(
        Buffer.concat([cipher.update(chunk), cipher.final(), cipher.getAuthTag()]),
      );
    };
    const pending = Buffer.alloc(CHUNK_BYTES);
    let filled = 0;
    for await (const data of source) {
      for (let offset = 0; offset < data.length;) {
        // 마지막 조각은 표시가 달라, 더 올 내용이 있을 때만 꽉 찬 조각을 씁니다.
        if (filled === CHUNK_BYTES) {
          await seal(pending, false);
          filled = 0;
        }
        const part = data.subarray(offset, offset + CHUNK_BYTES - filled);
        pending.set(part, filled);
        filled += part.length;
        offset += part.length;
      }
    }
    await seal(pending.subarray(0, filled), true);
    await file.sync();
  } finally {
    await file.close();
  }
}

/** 확인한 조각만 돌려줍니다. 끝까지 읽어야 파일이 온전한지 알 수 있습니다. */
export async function* readEncrypted(path: string, password: string): AsyncGenerator<Buffer> {
  const file = await open(path);
  try {
    const { size } = await file.stat();
    const header = await readExactly(file, 0, Math.min(size, HEADER_BYTES));
    if (!header.subarray(0, MAGIC.length).equals(MAGIC)) {
      throw backupError(
        tr(
          '백업 파일이 아닙니다. 확장자가 .tcbackup인 파일을 골라 주세요.',
          'This isn’t a backup file. Choose a file ending in .tcbackup.',
        ),
      );
    }
    if (size < HEADER_BYTES + TAG_BYTES) throw unreadableBackup();
    const key = await deriveKey(password, header.subarray(MAGIC.length));
    const count = Math.ceil((size - HEADER_BYTES) / SEALED_BYTES);
    for (let index = 0; index < count; index++) {
      const start = HEADER_BYTES + index * SEALED_BYTES;
      const sealed = await readExactly(file, start, Math.min(SEALED_BYTES, size - start));
      yield unseal(sealed, key, nonceOf(index, index === count - 1), header);
    }
  } finally {
    await file.close();
  }
}

function unseal(sealed: Buffer, key: Buffer, nonce: Buffer, header: Buffer): Buffer {
  if (sealed.length < TAG_BYTES) throw unreadableBackup();
  const body = sealed.subarray(0, -TAG_BYTES);
  try {
    const decipher = createDecipheriv(CIPHER, key, nonce, { authTagLength: TAG_BYTES })
      .setAAD(header)
      .setAuthTag(sealed.subarray(-TAG_BYTES));
    return Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw unreadableBackup();
  }
}

async function readExactly(file: FileHandle, position: number, length: number): Promise<Buffer> {
  const buffer = Buffer.alloc(length);
  for (let offset = 0; offset < length;) {
    const { bytesRead } = await file.read(buffer, offset, length - offset, position + offset);
    if (bytesRead === 0) throw unreadableBackup();
    offset += bytesRead;
  }
  return buffer;
}
