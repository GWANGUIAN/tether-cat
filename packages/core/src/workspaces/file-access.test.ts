import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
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

  it.each([
    // SDK는 앞뒤 공백을 자르고 읽습니다. 공백을 붙이면 폴더 안의 이름처럼 보입니다.
    ` ${join(outside, 'b.txt')}`,
    `${join(outside, 'b.txt')} `,
    '\tC:\\Windows\\win.ini',
    ' ~/.ssh/id_rsa',
    // Windows는 끝의 점과 공백을 무시하고, 콜론 뒤는 파일 안의 숨은 내용으로 봅니다.
    'a.txt.',
    'sub /a.txt',
    'a.txt::$DATA',
    'a.txt:hidden',
    'NUL',
    'sub/con.txt',
    'a\u0000.txt',
  ])('%j 처럼 다르게 읽힐 수 있는 경로는 폴더 안이어도 거부합니다', async (path) => {
    expect(await files.allowsPath(path)).toBe(false);
  });

  it('도구에 넘길 경로는 링크를 모두 푼 실제 위치입니다', async () => {
    expect(await files.resolvePath('inner/new/b.txt')).toBe(join(inside, 'sub', 'new', 'b.txt'));
    expect(files.relative(join(inside, 'sub', 'b.txt'))).toBe('sub/b.txt');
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
      ' C:/Windows/*',
      ' ../*',
    ];
    const allowed = await Promise.all(patterns.map((pattern) => files.allowsPattern('.', pattern)));
    expect(patterns.filter((_, index) => allowed[index])).toEqual([]);
    expect(await files.allowsPattern(outside, '*')).toBe(false);
  });
});
