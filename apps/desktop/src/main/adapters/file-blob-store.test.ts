import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppErrorException, MAX_FILE_BYTES } from '@tethercat/protocol';
import { afterAll, expect, it } from 'vitest';
import { FileBlobStore } from './file-blob-store.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-blobs-')));
const folder = join(root, 'work');
const outside = join(root, 'secret');
for (const path of [join(folder, 'sub'), outside]) mkdirSync(path, { recursive: true });
writeFileSync(join(folder, '요약.MD'), '회의 요약');
writeFileSync(join(outside, 'key.txt'), '비밀');
writeFileSync(join(folder, 'big.bin'), new Uint8Array(MAX_FILE_BYTES + 1));
symlinkSync(outside, join(folder, 'link'), 'junction');
afterAll(() => rmSync(root, { recursive: true, force: true }));

const blobs = new FileBlobStore(join(root, 'blobs'));

it('폴더 안의 파일을 나눠 읽고, 보여 준 뒤에 원본이 바뀌어도 같은 내용을 보냅니다', async () => {
  const file = await blobs.addFile(folder, '요약.MD');
  expect(file).toMatchObject({ name: '요약.MD', mime: 'text/markdown', size: 13 });
  writeFileSync(join(folder, '요약.MD'), '바뀐 내용');

  // 앱을 다시 켠 뒤에도 읽을 수 있습니다.
  const reopened = new FileBlobStore(join(root, 'blobs'));
  const first = await reopened.read(file.blobId, 0, 10);
  const second = await reopened.read(file.blobId, 10, 10);
  expect(first).toMatchObject({ totalSize: 13, sha256: second.sha256 });
  expect(Buffer.concat([first.data, second.data]).toString()).toBe('회의 요약');
  expect((await reopened.read(file.blobId, 13, 10)).data).toHaveLength(0);
});

it.each([
  [join(outside, 'key.txt'), 'PATH_NOT_ALLOWED'],
  ['../secret/key.txt', 'PATH_NOT_ALLOWED'],
  ['link/key.txt', 'PATH_NOT_ALLOWED'],
  ['~/.ssh/id_rsa', 'PATH_NOT_ALLOWED'],
  ['missing.txt', 'NOT_FOUND'],
  ['sub', 'NOT_FOUND'],
  ['big.bin', 'INVALID_INPUT'],
])('%s 은 %s 로 거부합니다', async (path, code) => {
  const error: unknown = await blobs.addFile(folder, path).catch((reason: unknown) => reason);
  expect(error instanceof AppErrorException && error.appError.code).toBe(code);
});

it('보관하지 않은 파일은 찾지 못했다고 알립니다', async () => {
  await expect(blobs.read(crypto.randomUUID(), 0, 10)).rejects.toThrow('NOT_FOUND');
});
