import type { PathRules } from './path-rules.js';

/** 에이전트에 맡기면 안 되는 폴더입니다. 모두 링크를 푼 실제 경로여야 합니다. */
export interface ProtectedFolders {
  /** 운영체제와 설치한 프로그램이 있는 폴더 */
  system: readonly string[];
  home: string;
  /** 사용자 폴더 안에서 로그인 값이나 앱의 설정이 있는 폴더 */
  personal: readonly string[];
  /** 연결한 디스크가 나란히 보이는 폴더. 디스크 전체는 막고 그 안쪽은 허용합니다. */
  mounts: readonly string[];
  /** `personal` 안에 있지만 사용자의 파일을 두는 드라이브. 전체는 막고 그 안쪽은 허용합니다. */
  drives: readonly string[];
  /** TetherCat의 대화, 설정, 로그인이 있는 폴더 */
  data: string;
}

export type FolderRejection =
  'not_local_path' | 'drive_root' | 'system' | 'home' | 'personal' | 'app_data';

/**
 * 에이전트에 맡기면 안 되는 폴더인지 판단합니다. 넓은 폴더를 등록하면 그 안의 보호할 폴더까지
 * 열리므로, 보호할 폴더를 품은 상위 폴더도 막습니다.
 * `realPath`는 링크를 모두 푼 실제 경로여야 합니다. 풀지 않으면 링크로 피해 갈 수 있습니다.
 */
export function checkFolder(
  realPath: string,
  folders: ProtectedFolders,
  rules: PathRules,
): FolderRejection | undefined {
  if (!rules.isPlain(realPath)) return 'not_local_path';
  const path = rules.path.resolve(realPath);
  const parent = rules.path.dirname(path);
  if (rules.path.parse(path).root === path || parent === path) return 'drive_root';
  // 막는 비교라서, 디스크에 따라 같은 이름이 될 수 있으면 같은 폴더로 봅니다.
  const isIn = (outer: string, inner: string) =>
    isInsideFolder(rules.fold(outer), rules.fold(inner), rules);
  const isSame = (a: string, b: string) => isIn(a, b) && isIn(b, a);

  const { system, home, personal, mounts, drives, data } = folders;
  if (
    drives.some((drive) => isSame(drive, path)) ||
    mounts.some((mount) => isSame(mount, path) || isSame(mount, parent))
  )
    return 'drive_root';
  if (system.some((folder) => isIn(folder, path) || isIn(path, folder))) return 'system';
  if (isIn(data, path)) return 'app_data';
  if (isIn(path, home)) return 'home';
  const isInDrive = [...mounts, ...drives].some((drive) => isIn(drive, path));
  if (personal.some((folder) => (isIn(folder, path) && !isInDrive) || isIn(path, folder)))
    return 'personal';
  if (isIn(path, data)) return 'app_data';
  return undefined;
}

/**
 * `child`가 `parent`와 같거나 그 안에 있는지 봅니다. 글자만 비교하므로 링크로 피해 갈 수 없게 하려면
 * 둘 다 실제 경로여야 합니다. Windows는 대소문자를 구분하지 않습니다. macOS는 디스크마다 다르고 실제
 * 경로에 디스크에 적힌 이름이 그대로 나오므로 구분합니다.
 */
export function isInsideFolder(parent: string, child: string, { path }: PathRules): boolean {
  const relative = path.relative(parent, child);
  return (
    relative === '' ||
    (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
  );
}
