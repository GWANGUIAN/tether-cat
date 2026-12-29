import { describe, expect, it } from 'vitest';
import { checkFolder as check, type ProtectedFolders } from './folder-policy.js';
import { macPathRules, windowsPathRules } from './path-rules.js';

const folders: ProtectedFolders = {
  system: ['C:\\Windows'],
  home: 'C:\\Users\\me',
  personal: [],
  mounts: [],
  drives: [],
  data: 'C:\\Users\\me\\.tethercat',
};

const checkFolder = (path: string, protectedFolders: ProtectedFolders) =>
  check(path, protectedFolders, windowsPathRules);

describe('Windows에서 등록할 수 없는 폴더', () => {
  it.each([
    ['C:\\', 'drive_root'],
    ['d:/', 'drive_root'],
    ['\\\\nas\\share', 'drive_root'],
    ['\\\\nas\\share\\', 'drive_root'],
    ['C:\\Windows', 'system'],
    ['c:\\WINDOWS\\System32', 'system'],
    ['C:\\Users\\me', 'home'],
    ['c:\\users\\ME\\', 'home'],
    ['C:\\Users', 'home'],
    ['C:\\Users\\me\\.tethercat', 'app_data'],
    ['C:\\Users\\me\\.tethercat\\claude', 'app_data'],
    ['C:\\Users\\me\\docs\\..', 'home'],
    ['\\\\?\\C:\\Users\\me\\docs', 'not_local_path'],
    ['\\\\.\\C:\\Users\\me\\docs', 'not_local_path'],
    ['docs', 'not_local_path'],
  ])('%s → %s', (path, reason) => {
    expect(checkFolder(path, folders)).toBe(reason);
  });

  it('데이터 폴더가 사용자 폴더 밖에 있으면 그 상위 폴더도 막습니다', () => {
    const moved = { ...folders, data: 'D:\\apps\\tethercat' };
    expect(checkFolder('D:\\apps', moved)).toBe('app_data');
  });

  it.each([
    'C:\\Users\\me\\docs',
    'C:\\Users\\me\\.tethercat-notes',
    'C:\\Windows-backup',
    'C:\\Users\\me\\..me',
    'D:\\work',
    '\\\\nas\\share\\work',
  ])('%s 은 등록할 수 있습니다', (path) => {
    expect(checkFolder(path, folders)).toBeUndefined();
  });
});

const macFolders: ProtectedFolders = {
  system: ['/System', '/Library', '/Applications', '/usr', '/private/etc', '/private/tmp'],
  home: '/Users/me',
  personal: ['/Users/me/Library', '/Users/me/.ssh', '/Users/me/설정'],
  mounts: ['/Volumes'],
  drives: ['/Users/me/Library/Mobile Documents/com~apple~CloudDocs'],
  data: '/Users/me/.tethercat',
};
const checkMac = (path: string) => check(path, macFolders, macPathRules);

describe('macOS에서 등록할 수 없는 폴더', () => {
  it.each([
    ['/', 'drive_root'],
    ['/Volumes', 'drive_root'],
    ['/volumes/USB', 'drive_root'],
    ['/System/Volumes/Data/Users/me/docs', 'system'],
    ['/LIBRARY', 'system'],
    ['/usr/local', 'system'],
    // 막을 폴더를 품은 상위 폴더입니다.
    ['/private', 'system'],
    ['/Users', 'home'],
    ['/Users/me', 'home'],
    ['/users/ME/', 'home'],
    ['/Users/me/Library/Application Support', 'personal'],
    ['/Users/me/library', 'personal'],
    ['/Users/me/.SSH', 'personal'],
    // 디스크에 따라 같은 이름으로 여는 표기입니다.
    ['/Users/me/.\u017fsh', 'personal'],
    ['/Users/me/.s\u200csh', 'personal'],
    ['/Users/me/설정'.normalize('NFD'), 'personal'],
    ['/Users/me/Library/Mobile Documents', 'personal'],
    ['/Users/me/Library/Mobile Documents/com~apple~CloudDocs', 'drive_root'],
    ['/Users/me/.TetherCat/claude', 'app_data'],
    // 실제 경로로 바꿔도 앞부분이 그대로 남는 특별한 표기입니다.
    ['/.nofollow/Users/me/.ssh', 'not_local_path'],
    ['/x/../.vol/1/2', 'not_local_path'],
    ['docs', 'not_local_path'],
  ])('%s → %s', (path, reason) => {
    expect(checkMac(path)).toBe(reason);
  });

  it.each([
    '/Users/me/docs',
    '/Users/me/한글 문서'.normalize('NFD'),
    '/Users/me/.sshfs',
    '/Users/me/Library/Mobile Documents/com~apple~CloudDocs/문서',
    '/Volumes/USB/work',
  ])('%s 은 등록할 수 있습니다', (path) => {
    expect(checkMac(path)).toBeUndefined();
  });
});
