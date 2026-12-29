import { randomUUID } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, it } from 'vitest';
import { MemoryBlobStore } from '../testing/memory-blob-store.js';
import { Attachments, toSafeName } from './attachments.js';
import { hostPathRules } from '../testing/host-path-rules.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-attachments-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));

let folder: string;
let blobs: MemoryBlobStore;
let attachments: Attachments;
beforeEach(() => {
  folder = mkdtempSync(join(root, 'work-'));
  blobs = new MemoryBlobStore();
  attachments = new Attachments(blobs, hostPathRules);
});

const upload = async (name: string, content: string | Uint8Array) => {
  const data = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const blobId = randomUUID();
  await blobs.writeUpload(blobId, { offset: 0, totalSize: data.length, data });
  return { blobId, name, size: data.length, mime: 'application/octet-stream' };
};
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

it('사진은 Claude에 바로 넘기고, 다른 파일은 작업 폴더에 저장합니다', async () => {
  const photo = await upload('사진.png', png);
  const { content: input } = await attachments.receive(folder, [
    photo,
    await upload('계약서.pdf', '%PDF'),
  ]);
  expect(input).toEqual({ images: [photo.blobId], files: ['받은 파일/계약서.pdf'] });
  expect(readFileSync(join(folder, '받은 파일', '계약서.pdf'), 'utf8')).toBe('%PDF');
  expect(readdirSync(join(folder, '받은 파일'))).toEqual(['계약서.pdf']);
  expect(await attachments.load({ id: 'a', text: '봐 줘', ...input })).toEqual({
    id: 'a',
    text: '봐 줘',
    images: [{ mime: 'image/png', data: png }],
    files: ['받은 파일/계약서.pdf'],
  });
});

it('이름만 사진이거나 너무 큰 사진은 파일로 저장합니다', async () => {
  const big = new Uint8Array(3 * 1024 * 1024 + 1);
  big.set(png);
  expect(
    await attachments.receive(folder, [
      await upload('가짜.png', '사진이 아닙니다'),
      await upload('큰.png', big),
    ]),
  ).toMatchObject({ content: { files: ['받은 파일/가짜.png', '받은 파일/큰.png'] } });
});

it('있던 파일을 덮어쓰지 않고, 같은 내용이면 새로 만들지 않습니다', async () => {
  mkdirSync(join(folder, '받은 파일'));
  writeFileSync(join(folder, '받은 파일', '메모.txt'), '원래 내용');
  const receive = async (text: string) =>
    (await attachments.receive(folder, [await upload('메모.txt', text)])).content.files;
  expect(await receive('새 내용')).toEqual(['받은 파일/메모 (2).txt']);
  expect(await receive('새 내용')).toEqual(['받은 파일/메모 (2).txt']);
  expect(await receive('다른 내용')).toEqual(['받은 파일/메모 (3).txt']);
  expect(readFileSync(join(folder, '받은 파일', '메모.txt'), 'utf8')).toBe('원래 내용');
});

it('저장할 폴더가 작업 폴더 밖을 가리키는 링크면 거부합니다', async () => {
  const outside = mkdtempSync(join(root, 'outside-'));
  symlinkSync(outside, join(folder, '받은 파일'), 'junction');
  await expect(attachments.receive(folder, [await upload('a.txt', 'a')])).rejects.toThrow(
    'PATH_NOT_ALLOWED',
  );
  expect(readdirSync(outside)).toEqual([]);
});

it('다 받지 못한 파일은 쓰지 않습니다', async () => {
  const file = await upload('a.txt', 'abc');
  const partial = { ...file, blobId: randomUUID() };
  await blobs.writeUpload(partial.blobId, { offset: 0, totalSize: 9, data: new Uint8Array(3) });
  await expect(attachments.receive(folder, [partial])).rejects.toThrow('NOT_FOUND');
});

it.each([
  ['보고서.pdf', '보고서.pdf'],
  ['../../.ssh/authorized_keys', 'authorized_keys'],
  [String.raw`C:\Windows\system.ini`, 'system.ini'],
  ['..', '첨부 파일'],
  ['.gitconfig', 'gitconfig'],
  ['a.txt:stream', 'a.txt_stream'],
  ['CON.txt', '_CON.txt'],
  ['끝.txt. .', '끝.txt'],
  ['a\u0000b?.txt', 'a_b_.txt'],
  ['가.txt', '가.txt'.normalize('NFC')],
  [`${'긴'.repeat(300)}.pdf`, `${'긴'.repeat(96)}.pdf`],
])('%j 이름은 %j 로 저장합니다', (name, expected) => {
  expect(toSafeName(name)).toBe(expected);
});
