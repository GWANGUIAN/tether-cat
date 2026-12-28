import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { privateFolders } from './private-folders.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-private-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('그 방의 폴더만 지우고, 링크가 가리키는 곳은 지우지 않습니다', async () => {
  const folders = privateFolders(join(root, 'rooms'));
  const [folder, other] = [await folders.create('a'), await folders.create('b')];
  const outside = join(root, 'outside');
  mkdirSync(outside);
  for (const path of [folder, other, outside]) writeFileSync(join(path, 'keep.txt'), '내용');
  symlinkSync(outside, join(folder, 'link'), 'junction');

  await folders.delete('a');
  await folders.delete('a');
  expect(existsSync(folder)).toBe(false);
  expect(existsSync(join(other, 'keep.txt'))).toBe(true);
  expect(existsSync(join(outside, 'keep.txt'))).toBe(true);
});
