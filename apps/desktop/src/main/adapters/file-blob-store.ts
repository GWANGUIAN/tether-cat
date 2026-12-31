import { createHash, randomUUID } from 'node:crypto';
import {
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { type BlobStore, FileAccess, type PathRules } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  createAppError,
  type FileRef,
  MAX_FILE_BYTES,
} from '@tethercat/protocol';
import { mimeOf } from './mime-types.js';

const UPLOAD_FOLDER = 'uploads';
/** 메시지로 이어지지 않은 파일을 지우기까지의 시간입니다. 지운 뒤에는 폰이 처음부터 다시 보냅니다. */
const UPLOAD_LIFETIME_MS = 7 * 24 * 60 * 60_000;

/**
 * 폰에 보여 줄 파일을 `<root>/<blobId>/<sha256>`에 복사해 둡니다. 폰이 보내는 중인 파일은
 * `<root>/uploads/<blobId>.<전체 크기>`에 이어 붙입니다.
 */
export class FileBlobStore implements BlobStore {
  readonly #root: string;
  readonly #rules: PathRules;
  /** 같은 파일의 조각은 한 번에 하나씩 씁니다. */
  readonly #writing = new Map<string, Promise<unknown>>();

  constructor(root: string, rules: PathRules) {
    this.#root = root;
    this.#rules = rules;
  }

  async addFile(folder: string, path: string): Promise<FileRef> {
    const files = new FileAccess(folder, this.#rules);
    // 권한이 없거나 링크가 꼬여 확인할 수 없는 경로도 거부합니다.
    if (!(await files.allowsPath(path).catch(() => false))) {
      throw failure(
        'PATH_NOT_ALLOWED',
        tr(
          '작업 폴더 밖의 파일은 보낼 수 없습니다.',
          'Files outside the working folder can’t be sent.',
        ),
      );
    }
    // macOS는 한글 이름을 자모로 나눠 저장하기도 합니다.
    const name = this.#rules.path.basename(path).normalize('NFC');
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
    await writeFile(join(target, hashOf(data)), data);
    return blobId;
  }

  writeUpload(
    blobId: string,
    chunk: { offset: number; totalSize: number; data: Uint8Array },
  ): Promise<number> {
    return this.#inOrder(blobId, async () => {
      const kept = await this.#find(blobId);
      if (kept) return (await stat(kept.path)).size;
      const { offset, totalSize, data } = chunk;
      const folder = join(this.#root, UPLOAD_FOLDER);
      await mkdir(folder, { recursive: true });
      const file = await open(join(folder, `${blobId}.${String(totalSize)}`), 'a');
      try {
        const { size } = await file.stat();
        if (offset !== size) return size;
        if (offset + data.length > totalSize) {
          throw failure(
            'INVALID_INPUT',
            tr(
              '파일의 크기가 처음과 다릅니다. 다시 첨부해 주세요.',
              'The file size has changed. Please attach it again.',
            ),
          );
        }
        await file.appendFile(data);
        return size + data.length;
      } finally {
        await file.close();
      }
    });
  }

  keepUpload(blobId: string): Promise<boolean> {
    return this.#inOrder(blobId, async () => {
      if (await this.#find(blobId)) return false;
      const folder = join(this.#root, UPLOAD_FOLDER);
      for (const name of await listFolder(folder)) {
        if (!name.startsWith(`${blobId}.`)) continue;
        const data = await readFile(join(folder, name));
        if (data.length !== Number(name.slice(blobId.length + 1))) continue;
        const target = join(this.#root, blobId);
        await mkdir(target, { recursive: true });
        await rename(join(folder, name), join(target, hashOf(data)));
        return true;
      }
      throw notFound();
    });
  }

  /** 첨부하다 그만두어 남은 파일을 지웁니다. 앱을 켤 때 부릅니다. */
  async removeOldUploads(now: number): Promise<void> {
    const folder = join(this.#root, UPLOAD_FOLDER);
    for (const name of await listFolder(folder)) {
      const { mtimeMs } = await stat(join(folder, name));
      if (now - mtimeMs > UPLOAD_LIFETIME_MS) await rm(join(folder, name), { force: true });
    }
  }

  delete(blobId: string): Promise<void> {
    return this.#inOrder(blobId, () =>
      rm(join(this.#root, blobId), { recursive: true, force: true, maxRetries: 5 }),
    );
  }

  async readAll(blobId: string): Promise<Uint8Array> {
    const kept = await this.#find(blobId);
    if (!kept) throw notFound();
    return readFile(kept.path);
  }

  /** `blobId`는 프로토콜이 UUID인지 확인한 값이라 다른 폴더를 가리킬 수 없습니다. */
  async #find(blobId: string): Promise<{ path: string; sha256: string } | undefined> {
    const folder = join(this.#root, blobId);
    const [sha256] = await listFolder(folder);
    return sha256 === undefined ? undefined : { path: join(folder, sha256), sha256 };
  }

  #inOrder<T>(blobId: string, run: () => Promise<T>): Promise<T> {
    const work = (this.#writing.get(blobId) ?? Promise.resolve()).then(run, run);
    this.#writing.set(blobId, work);
    const forget = () => {
      if (this.#writing.get(blobId) === work) this.#writing.delete(blobId);
    };
    work.then(forget, forget);
    return work;
  }

  async read(blobId: string, offset: number, maxBytes: number) {
    const kept = await this.#find(blobId);
    if (!kept) throw notFound();
    const file = await open(kept.path);
    try {
      const { size: totalSize } = await file.stat();
      const length = Math.max(0, Math.min(maxBytes, totalSize - offset));
      const { buffer, bytesRead } = await file.read(new Uint8Array(length), 0, length, offset);
      return { data: buffer.subarray(0, bytesRead), totalSize, sha256: kept.sha256 };
    } finally {
      await file.close();
    }
  }
}

const hashOf = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

const notFound = () =>
  failure('NOT_FOUND', tr('PC에서 파일을 찾지 못했습니다.', 'Couldn’t find the file on your PC.'));

/** 없는 폴더는 비어 있는 것으로 봅니다. */
async function listFolder(folder: string): Promise<string[]> {
  try {
    return await readdir(folder);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

async function realPathOf(path: string, name: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    if (isMissing(error))
      throw failure(
        'NOT_FOUND',
        tr(`'${name}' 파일을 찾지 못했습니다.`, `Couldn’t find the file “${name}”.`),
      );
    throw error;
  }
}

async function readWhole(path: string, name: string): Promise<Uint8Array> {
  // 폴더는 열 수 없으므로 먼저 확인하지 않고 연 뒤에 봅니다.
  const file = await open(path).catch(() => undefined);
  if (!file)
    throw failure(
      'NOT_FOUND',
      tr(`'${name}'은 열 수 있는 파일이 아닙니다.`, `“${name}” can’t be opened as a file.`),
    );
  try {
    const stats = await file.stat();
    if (!stats.isFile())
      throw failure(
        'NOT_FOUND',
        tr(`'${name}'은 열 수 있는 파일이 아닙니다.`, `“${name}” can’t be opened as a file.`),
      );
    if (stats.size > MAX_FILE_BYTES) {
      throw failure(
        'INVALID_INPUT',
        tr(
          `'${name}' 파일이 20MB보다 커서 보낼 수 없습니다.`,
          `“${name}” is larger than 20 MB and can’t be sent.`,
        ),
      );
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
