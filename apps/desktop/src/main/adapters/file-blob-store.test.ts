import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppErrorException, MAX_FILE_BYTES } from '@tethercat/protocol';
import { afterAll, describe, expect, it } from 'vitest';
import { hostPathRules } from '@tethercat/core/testing';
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

const blobs = new FileBlobStore(join(root, 'blobs'), hostPathRules);

it('폴더 안의 파일을 나눠 읽고, 보여 준 뒤에 원본이 바뀌어도 같은 내용을 보냅니다', async () => {
  const file = await blobs.addFile(folder, '요약.MD');
  expect(file).toMatchObject({ name: '요약.MD', mime: 'text/markdown', size: 13 });
  writeFileSync(join(folder, '요약.MD'), '바뀐 내용');

  // 앱을 다시 켠 뒤에도 읽을 수 있습니다.
  const reopened = new FileBlobStore(join(root, 'blobs'), hostPathRules);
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

it('지운 파일만 사라지고 원본은 그대로입니다', async () => {
  writeFileSync(join(folder, '원본.txt'), '원본');
  const [first, second] = [
    await blobs.addFile(folder, '원본.txt'),
    await blobs.addFile(folder, '원본.txt'),
  ];
  await blobs.delete(first.blobId);
  await blobs.delete(first.blobId);
  await expect(blobs.readAll(first.blobId)).rejects.toThrow('NOT_FOUND');
  expect((await blobs.readAll(second.blobId)).toString()).toBe('원본');
  expect(readdirSync(folder)).toContain('원본.txt');
});

describe('폰이 보내는 파일', () => {
  const data = new TextEncoder().encode('0123456789');
  const totalSize = data.length;
  const write = (blobId: string, offset: number, end: number, store = blobs) =>
    store.writeUpload(blobId, { offset, totalSize, data: data.subarray(offset, end) });
  const uploads = join(root, 'blobs', 'uploads');

  it('앱을 다시 켜도 받은 곳부터 이어 받고, 같은 조각이 두 번 와도 겹치지 않습니다', async () => {
    const blobId = crypto.randomUUID();
    expect(await Promise.all([write(blobId, 0, 4), write(blobId, 0, 4)])).toEqual([4, 4]);
    const reopened = new FileBlobStore(join(root, 'blobs'), hostPathRules);
    expect(await write(blobId, 7, 10, reopened)).toBe(4);
    await expect(reopened.keepUpload(blobId)).rejects.toThrow('NOT_FOUND');
    expect(await write(blobId, 4, 10, reopened)).toBe(10);
    expect(await reopened.keepUpload(blobId)).toBe(true);
    expect(await reopened.keepUpload(blobId)).toBe(false);
    expect(await blobs.readAll(blobId)).toEqual(Buffer.from(data));
    expect(readdirSync(uploads)).toEqual([]);
    // 메시지를 다시 보내도 파일은 또 받지 않습니다.
    expect(await write(blobId, 0, 4)).toBe(10);
  });

  it('알린 크기보다 많이 보내면 거부합니다', async () => {
    const chunk = { offset: 0, totalSize: 3, data };
    await expect(blobs.writeUpload(crypto.randomUUID(), chunk)).rejects.toThrow('INVALID_INPUT');
  });

  it('보내다 만 파일은 오래되면 지웁니다', async () => {
    const day = 24 * 60 * 60_000;
    await write(crypto.randomUUID(), 0, 4);
    const count = readdirSync(uploads).length;
    await blobs.removeOldUploads(Date.now() + 6 * day);
    expect(readdirSync(uploads)).toHaveLength(count);
    await blobs.removeOldUploads(Date.now() + 8 * day);
    expect(readdirSync(uploads)).toEqual([]);
  });
});
