import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileAccess } from '@tethercat/core';
import { afterAll, expect, it } from 'vitest';
import { findBuiltinTool } from './builtin-tools.js';
import { hostPathRules } from '@tethercat/core/testing';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-tools-')));
const inside = join(root, 'docs');
const outside = join(root, 'secret');
for (const folder of [inside, outside]) mkdirSync(folder);
symlinkSync(outside, join(inside, 'link'), 'junction');
afterAll(() => rmSync(root, { recursive: true, force: true }));

const files = new FileAccess(inside, hostPathRules);
const context = { files, cwd: inside };
const allows = async (name: string, input: unknown) =>
  !(await findBuiltinTool(name)?.inspect(input, context))?.isOutsideFolder;

it('도구마다 경로를 확인하고, 모르는 도구는 없습니다', async () => {
  expect(await allows('Read', { file_path: 'a.txt' })).toBe(true);
  expect(await allows('Read', { file_path: 'link/b.txt' })).toBe(false);
  expect(await allows('Glob', { pattern: '*' })).toBe(true);
  expect(await allows('Glob', { pattern: '*', path: '..' })).toBe(false);
  expect(await allows('Grep', { pattern: 'x' })).toBe(true);
  expect(await allows('Grep', { pattern: 'x', path: 'link' })).toBe(false);
  await expect(allows('Read', { path: 'a.txt' })).rejects.toThrow('file_path');
  for (const name of ['Agent', 'WebFetch', 'constructor']) {
    expect(findBuiltinTool(name)).toBeUndefined();
  }
});

const inspect = async (name: string, input: unknown) =>
  (await findBuiltinTool(name)?.inspect(input, context))?.input;

it('확인한 실제 위치로 입력을 바꿔 실행합니다', async () => {
  expect(await inspect('Read', { file_path: './sub/../a.txt', limit: 3 })).toEqual({
    file_path: join(inside, 'a.txt'),
    limit: 3,
  });
  expect(await inspect('Glob', { pattern: '*' })).toEqual({ pattern: '*', path: inside });
  expect(await inspect('Grep', { pattern: 'x' })).toEqual({ pattern: 'x', path: inside });
});

it('다른 위치와 이어진 파일을 고칠 때는 매번 확인합니다', async () => {
  writeFileSync(join(outside, 'shared.txt'), 'x');
  linkSync(join(outside, 'shared.txt'), join(inside, 'hard.txt'));
  const input = { file_path: join(inside, 'hard.txt'), content: 'y' };
  const call = await findBuiltinTool('Write')?.inspect(input, context);
  expect(call).toMatchObject({ risk: 'edit', needsCare: true });
});
