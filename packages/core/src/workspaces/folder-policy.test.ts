import { describe, expect, it } from 'vitest';
import { checkFolder } from './folder-policy.js';

const folders = {
  windows: 'C:\\Windows',
  home: 'C:\\Users\\me',
  data: 'C:\\Users\\me\\.tethercat',
};

describe('등록할 수 없는 폴더', () => {
  it.each([
    ['C:\\', 'drive_root'],
    ['d:/', 'drive_root'],
    ['\\\\nas\\share', 'drive_root'],
    ['\\\\nas\\share\\', 'drive_root'],
    ['C:\\Windows', 'windows'],
    ['c:\\WINDOWS\\System32', 'windows'],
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
