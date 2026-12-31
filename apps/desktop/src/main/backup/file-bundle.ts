import type { Dirent } from 'node:fs';
import { type FileHandle, mkdir, open, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tr } from '@tethercat/protocol';
import { z } from 'zod';
import { backupError, unreadableBackup } from './backup-error.js';

/*
 * 여러 파일을 하나로 잇습니다. 파일마다 머리말의 길이(4바이트), 머리말(JSON), 내용이 옵니다.
 */
const headerSchema = z.object({ path: z.string().max(4000), size: z.int().min(0) });
const MAX_HEADER_BYTES = 16 * 1024;
const READ_BYTES = 1024 * 1024;

export interface BundleFile {
  /** 묶음 안의 경로입니다. `/`로 나눕니다. */
  path: string;
  source: string;
}

/** 폴더 안의 파일입니다. 링크는 다른 곳을 가리킬 수 있어 따라가지 않습니다. */
export async function* listFiles(source: string, path: string): AsyncGenerator<BundleFile> {
  for (const entry of await readFolder(source)) {
    const file = { path: `${path}/${entry.name}`, source: join(source, entry.name) };
    if (entry.isDirectory()) yield* listFiles(file.source, file.path);
    else if (entry.isFile()) yield file;
  }
}

async function readFolder(path: string): Promise<Dirent[]> {
  try {
    return await readdir(path, { withFileTypes: true });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return [];
    throw error;
  }
}

/** 다른 프로그램이 쓰고 있어 열지 못한 파일은 건너뛰고 알립니다. */
export async function* packFiles(
  files: AsyncIterable<BundleFile>,
  onSkip: (path: string) => void,
): AsyncGenerator<Uint8Array> {
  for await (const { path, source } of files) {
    const file = await open(source).catch(() => undefined);
    if (file) yield* packFile(file, path);
    else onSkip(path);
  }
}

async function* packFile(file: FileHandle, path: string): AsyncGenerator<Uint8Array> {
  try {
    const { size } = await file.stat();
    const header = Buffer.from(JSON.stringify({ path, size }));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(header.length);
    yield Buffer.concat([length, header]);
    for (let offset = 0; offset < size;) {
      const buffer = Buffer.alloc(Math.min(READ_BYTES, size - offset));
      const { bytesRead } = await file.read(buffer, 0, buffer.length, offset);
      if (bytesRead === 0) {
        throw backupError(
          tr(
            '백업하는 동안 파일이 바뀌었습니다. 작업이 끝난 뒤 다시 해 주세요.',
            'A file changed during the backup. Try again after the task finishes.',
          ),
        );
      }
      yield buffer.subarray(0, bytesRead);
      offset += bytesRead;
    }
  } finally {
    await file.close();
  }
}

/** 묶음의 파일을 `target` 안에 만듭니다. 허용하지 않은 경로가 있으면 모두 거부합니다. */
export async function unpackFiles(
  source: AsyncIterable<Buffer>,
  target: string,
  isAllowed: (path: string) => boolean,
): Promise<void> {
  const reader = new ChunkReader(source);
  while (!(await reader.isDone())) {
    const length = (await reader.take(4)).readUInt32BE();
    if (length > MAX_HEADER_BYTES) throw unreadableBackup();
    const { path, size } = readHeader(await reader.take(length));
    if (!isSafePath(path) || !isAllowed(path)) throw unreadableBackup();
    const destination = join(target, ...path.split('/'));
    await mkdir(dirname(destination), { recursive: true });
    const file = await open(destination, 'wx');
    try {
      for await (const part of reader.parts(size)) await file.writeFile(part);
    } finally {
      await file.close();
    }
  }
}

function readHeader(data: Buffer) {
  try {
    return headerSchema.parse(JSON.parse(data.toString('utf8')));
  } catch {
    throw unreadableBackup();
  }
}

/** 폴더 밖이나 Windows의 특별한 경로(`C:`, `파일:스트림`)를 가리키지 못하게 합니다. */
const isSafePath = (path: string) =>
  path
    .split('/')
    // oxlint-disable-next-line no-control-regex
    .every((name) => name !== '' && !/^\.{1,2}$|[\\:*?"<>|\u0000-\u001f]|[. ]$/.test(name));

class ChunkReader {
  readonly #source: AsyncIterator<Buffer>;
  #buffer: Buffer = Buffer.alloc(0);

  constructor(source: AsyncIterable<Buffer>) {
    this.#source = source[Symbol.asyncIterator]();
  }

  async isDone(): Promise<boolean> {
    return !(await this.#fill());
  }

  async take(length: number): Promise<Buffer> {
    const parts: Buffer[] = [];
    for await (const part of this.parts(length)) parts.push(part);
    return Buffer.concat(parts);
  }

  async *parts(length: number): AsyncGenerator<Buffer> {
    for (let left = length; left > 0;) {
      if (!(await this.#fill())) throw unreadableBackup();
      const part = this.#buffer.subarray(0, left);
      this.#buffer = this.#buffer.subarray(part.length);
      left -= part.length;
      yield part;
    }
  }

  async #fill(): Promise<boolean> {
    while (this.#buffer.length === 0) {
      const next = await this.#source.next();
      if (next.done) return false;
      this.#buffer = next.value;
    }
    return true;
  }
}
