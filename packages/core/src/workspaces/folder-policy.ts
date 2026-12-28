import { win32 } from 'node:path';

/** 모두 링크를 푼 실제 경로여야 합니다. */
export interface ProtectedFolders {
  windows: string;
  home: string;
  /** TetherCat의 대화, 설정, 로그인이 있는 폴더 */
  data: string;
}

export type FolderRejection = 'not_local_path' | 'drive_root' | 'windows' | 'home' | 'app_data';

/**
 * 에이전트에 맡기면 안 되는 폴더인지 판단합니다. 넓은 폴더를 등록하면 그 안의 보호할 폴더까지
 * 열리므로, 보호할 폴더를 품은 상위 폴더도 막습니다.
 * `realPath`는 링크를 모두 푼 실제 경로여야 합니다. 풀지 않으면 링크로 피해 갈 수 있습니다.
 */
export function checkFolder(
  realPath: string,
  folders: ProtectedFolders,
): FolderRejection | undefined {
  // `\\?\`와 `\\.\`는 아래 비교를 피해 가는 다른 표기입니다.
  if (!win32.isAbsolute(realPath) || /^[\\/]{2}[?.][\\/]/.test(realPath)) return 'not_local_path';
  const path = win32.resolve(realPath);
  if (win32.parse(path).root === path || win32.dirname(path) === path) return 'drive_root';
  if (isInsideFolder(folders.windows, path) || isInsideFolder(path, folders.windows))
    return 'windows';
  if (isInsideFolder(folders.data, path)) return 'app_data';
  if (isInsideFolder(path, folders.home)) return 'home';
  if (isInsideFolder(path, folders.data)) return 'app_data';
  return undefined;
}

/**
 * `child`가 `parent`와 같거나 그 안에 있는지 봅니다. 대소문자는 구분하지 않습니다.
 * 글자만 비교하므로 링크로 피해 갈 수 없게 하려면 둘 다 실제 경로여야 합니다.
 */
export function isInsideFolder(parent: string, child: string): boolean {
  const relative = win32.relative(parent, child);
  return (
    relative === '' ||
    (relative !== '..' && !relative.startsWith('..\\') && !win32.isAbsolute(relative))
  );
}
