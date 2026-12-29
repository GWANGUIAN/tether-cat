import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { hostPathRules } from '../testing/host-path-rules.js';
import { FileAccess } from './file-access.js';
import { windowsPathRules } from './path-rules.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-files-')));
const inside = join(root, 'docs');
const outside = join(root, 'docs-secret');
for (const folder of [join(inside, 'sub'), outside]) mkdirSync(folder, { recursive: true });
writeFileSync(join(inside, 'a.txt'), '안');
writeFileSync(join(outside, 'b.txt'), '밖');
symlinkSync(outside, join(inside, 'link'), 'junction');
symlinkSync(join(inside, 'sub'), join(inside, 'inner'), 'junction');
// 아직 없는 곳을 가리키는 링크입니다. 여기에 쓰면 폴더 밖에 파일이 생깁니다.
symlinkSync(join(outside, 'missing'), join(inside, 'to-missing'), 'junction');
afterAll(() => rmSync(root, { recursive: true, force: true }));

const files = new FileAccess(inside, hostPathRules);
const isWindows = hostPathRules === windowsPathRules;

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
    'to-missing',
    'to-missing/a.txt',
    '/etc/passwd',
    '~/.ssh/id_rsa',
    '//server/share/a.txt',
    ...(isWindows
      ? ['C:\\Windows\\win.ini', '\\\\server\\share\\a.txt', `\\\\?\\${join(outside, 'b.txt')}`]
      : [`/.nofollow${join(outside, 'b.txt')}`, `/.nofollow${join(inside, 'a.txt')}`]),
  ])('%s 은 거부합니다', async (path) => {
    // 확인할 수 없는 경로는 던집니다. 부르는 쪽이 모두 거부로 다룹니다.
    expect(await files.allowsPath(path).catch(() => false)).toBe(false);
  });

  it.each([
    // SDK는 앞뒤 공백을 자르고 읽습니다. 공백을 붙이면 폴더 안의 이름처럼 보입니다.
    ` ${join(outside, 'b.txt')}`,
    `${join(outside, 'b.txt')} `,
    '\tC:\\Windows\\win.ini',
    ' ~/.ssh/id_rsa',
    'a\u0000.txt',
    // Windows는 끝의 점과 공백을 무시하고, 콜론 뒤는 파일 안의 숨은 내용으로 봅니다.
    ...(isWindows
      ? ['a.txt.', 'sub /a.txt', 'a.txt::$DATA', 'a.txt:hidden', 'NUL', 'sub/con.txt']
      : ['a.txt/..namedfork/rsrc', 'a.txt/..NamedFork/data']),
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
      ...(isWindows ? ['C:/Windows/*'] : []),
      ' C:/Windows/*',
      ' ../*',
    ];
    const allowed = await Promise.all(patterns.map((pattern) => files.allowsPattern('.', pattern)));
    expect(patterns.filter((_, index) => allowed[index])).toEqual([]);
    expect(await files.allowsPattern(outside, '*')).toBe(false);
  });
});

// 같은 파일을 여러 이름으로 여는 macOS의 디스크에서만 확인할 수 있습니다.
describe.runIf(process.platform === 'darwin')('macOS의 이름 비교', () => {
  const nfd = '한글 폴더'.normalize('NFD');
  const nfc = nfd.normalize('NFC');
  mkdirSync(join(inside, nfd));
  symlinkSync(outside, join(inside, nfd, '링크'.normalize('NFD')));

  it('한글 자모를 나눠 적은 이름도 실제 이름으로 찾고, 그 안의 링크도 막습니다', async () => {
    const real = join(inside, nfd);
    expect(await files.resolvePath(nfc)).toBe(real);
    expect(await files.resolvePath(join(nfd, 'new.txt'))).toBe(join(real, 'new.txt'));
    for (const path of [join(nfc, '링크', 'b.txt'), join(nfd, '링크'.normalize('NFD'), 'b.txt')]) {
      expect(await files.resolvePath(path)).toBeUndefined();
    }
    const nested = new FileAccess(real, hostPathRules);
    expect(await nested.resolvePath(join(inside, nfc, 'a.txt'))).toBe(join(real, 'a.txt'));
    expect(await nested.allowsPath(join(inside, nfc, '..', 'a.txt'))).toBe(false);
  });

  it('폴더의 대소문자를 바꿔 적어도 실제 이름으로 찾습니다', async () => {
    expect(await files.resolvePath(join(root, 'DOCS', 'A.txt'))).toBe(join(inside, 'a.txt'));
    expect(await files.allowsPath(join(root, 'DOCS-secret', 'b.txt'))).toBe(false);
  });
});
