import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { findBuiltinTool } from './builtin-tools.js';
import { FileAccess } from './file-access.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-files-')));
const inside = join(root, 'docs');
const outside = join(root, 'docs-secret');
for (const folder of [join(inside, 'sub'), outside]) mkdirSync(folder, { recursive: true });
writeFileSync(join(inside, 'a.txt'), '안');
writeFileSync(join(outside, 'b.txt'), '밖');
symlinkSync(outside, join(inside, 'link'), 'junction');
symlinkSync(join(inside, 'sub'), join(inside, 'inner'), 'junction');
afterAll(() => rmSync(root, { recursive: true, force: true }));

const files = new FileAccess(inside);
const allows = (name: string, input: unknown) => findBuiltinTool(name)?.allows(input, files);

describe('파일 읽기 범위', () => {
  it.each([
    'a.txt',
    join(inside, 'a.txt'),
    inside,
    join(inside, 'A.TXT'),
    'sub/../a.txt',
    'inner/new.txt',
    'missing/file.txt',
    '..notes.txt',
  ])('%s 은 읽을 수 있습니다', async (path) => {
    expect(await files.allowsPath(path)).toBe(true);
  });

  it.each([
    join(outside, 'b.txt'),
    '../docs-secret/b.txt',
    'sub/../../docs-secret/b.txt',
    'link/b.txt',
    'link/missing.txt',
    root,
    'C:\\Windows\\win.ini',
    '/etc/passwd',
    '~/.ssh/id_rsa',
    '\\\\server\\share\\a.txt',
    '//server/share/a.txt',
    `\\\\?\\${join(outside, 'b.txt')}`,
  ])('%s 은 거부합니다', async (path) => {
    expect(await files.allowsPath(path)).toBe(false);
  });

  it('찾기 패턴으로도 밖을 볼 수 없습니다', async () => {
    expect(await files.allowsPattern('.', '**/*.txt')).toBe(true);
    expect(await files.allowsPattern('sub', '*.{txt,md}')).toBe(true);
    const patterns = [
      '../**',
      'sub/../../**',
      '{..,sub}/*',
      `${outside}/*`,
      '~/*',
      'link/*',
      'C:/Windows/*',
    ];
    const allowed = await Promise.all(patterns.map((pattern) => files.allowsPattern('.', pattern)));
    expect(patterns.filter((_, index) => allowed[index])).toEqual([]);
    expect(await files.allowsPattern(outside, '*')).toBe(false);
  });
});

describe('SDK 도구', () => {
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
});
