import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readdir, realpath, writeFile } from 'node:fs/promises';
import { join, resolve, win32 } from 'node:path';
import { type BlobStore, FileAccess } from '@tethercat/core';
import {
  AppErrorException,
  createAppError,
  type FileRef,
  MAX_FILE_BYTES,
} from '@tethercat/protocol';
import { mimeOf } from './mime-types.js';

/** 폰에 보여 줄 파일을 `<root>/<blobId>/<sha256>`에 복사해 둡니다. */
export class FileBlobStore implements BlobStore {
  readonly #root: string;

  constructor(root: string) {
    this.#root = root;
  }

  async addFile(folder: string, path: string): Promise<FileRef> {
    const files = new FileAccess(folder);
    // 권한이 없거나 링크가 꼬여 확인할 수 없는 경로도 거부합니다.
    if (!(await files.allowsPath(path).catch(() => false))) {
      throw failure('PATH_NOT_ALLOWED', '작업 폴더 밖의 파일은 보낼 수 없습니다.');
    }
    const name = win32.basename(path);
    const data = await readWhole(await realPathOf(resolve(folder, path), name), name);
    const blobId = await this.#save(data);
    return { name, blobId, size: data.length, mime: mimeOf(name) };
  }

  addImage(data: Uint8Array): Promise<string> {
    return this.#save(data);
  }

  async #save(data: Uint8Array): Promise<string> {
    const blobId = randomUUID();
    const target = join(this.#root, blobId);
    await mkdir(target, { recursive: true });
    await writeFile(join(target, createHash('sha256').update(data).digest('hex')), data);
    return blobId;
  }

  async read(blobId: string, offset: number, maxBytes: number) {
    // `blobId`는 프로토콜이 UUID인지 확인한 값이라 다른 폴더를 가리킬 수 없습니다.
    const folder = join(this.#root, blobId);
    const [sha256] = await readdir(folder).catch((error: unknown) => {
      if (isMissing(error)) return [];
      throw error;
    });
    if (sha256 === undefined) throw failure('NOT_FOUND', 'PC에서 파일을 찾지 못했습니다.');
    const file = await open(join(folder, sha256));
    try {
      const { size: totalSize } = await file.stat();
      const length = Math.max(0, Math.min(maxBytes, totalSize - offset));
      const { buffer, bytesRead } = await file.read(new Uint8Array(length), 0, length, offset);
      return { data: buffer.subarray(0, bytesRead), totalSize, sha256 };
    } finally {
      await file.close();
    }
  }
}

async function realPathOf(path: string, name: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    if (isMissing(error)) throw failure('NOT_FOUND', `'${name}' 파일을 찾지 못했습니다.`);
    throw error;
  }
}

async function readWhole(path: string, name: string): Promise<Uint8Array> {
  // 폴더는 열 수 없으므로 먼저 확인하지 않고 연 뒤에 봅니다.
  const file = await open(path).catch(() => undefined);
  if (!file) throw failure('NOT_FOUND', `'${name}'은 열 수 있는 파일이 아닙니다.`);
  try {
    const stats = await file.stat();
    if (!stats.isFile()) throw failure('NOT_FOUND', `'${name}'은 열 수 있는 파일이 아닙니다.`);
    if (stats.size > MAX_FILE_BYTES) {
      throw failure('INVALID_INPUT', `'${name}' 파일이 20MB보다 커서 보낼 수 없습니다.`);
    }
    return await file.readFile();
  } finally {
    await file.close();
  }
}

const isMissing = (error: unknown) =>
  error instanceof Error &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR');

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}
