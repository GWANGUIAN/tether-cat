import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileAccess } from '@tethercat/core';
import { afterAll, expect, it } from 'vitest';
import { findBuiltinTool } from './builtin-tools.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-tools-')));
const inside = join(root, 'docs');
const outside = join(root, 'secret');
for (const folder of [inside, outside]) mkdirSync(folder);
symlinkSync(outside, join(inside, 'link'), 'junction');
afterAll(() => rmSync(root, { recursive: true, force: true }));

const files = new FileAccess(inside);
const allows = (name: string, input: unknown) => findBuiltinTool(name)?.allows(input, files);

it('도구마다 경로를 확인하고, 모르는 도구는 없습니다', async () => {
  expect(await allows('Read', { file_path: 'a.txt' })).toBe(true);
  expect(await allows('Read', { file_path: 'link/b.txt' })).toBe(false);
  expect(await allows('Glob', { pattern: '*' })).toBe(true);
  expect(await allows('Glob', { pattern: '*', path: '..' })).toBe(false);
  expect(await allows('Grep', { pattern: 'x' })).toBe(true);
  expect(await allows('Grep', { pattern: 'x', path: 'link' })).toBe(false);
  await expect(allows('Read', { path: 'a.txt' })).rejects.toThrow('file_path');
  for (const name of ['Bash', 'Write', 'constructor']) {
    expect(findBuiltinTool(name)).toBeUndefined();
  }
});
