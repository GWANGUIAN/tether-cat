import { realpath } from 'node:fs/promises';
import { dirname, isAbsolute, resolve, win32 } from 'node:path';
import { isInsideFolder } from './folder-policy.js';

/** `**`나 `*` 앞의 고정된 부분입니다. 링크를 거쳐 밖으로 나가는지 확인할 때 씁니다. */
const fixedPart = (pattern: string) => pattern.split(/[*?[{(!]/, 1)[0] ?? '';

/** 작업 폴더 하나의 읽기 범위입니다. `folder`는 링크를 모두 푼 실제 경로여야 합니다. */
export class FileAccess {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  /** 없는 파일도 폴더 안이면 허용합니다. 없다는 것은 도구가 알려 줍니다. */
  async allowsPath(path: string): Promise<boolean> {
    // `~`는 사용자 폴더로 바뀔 수 있습니다.
    if (path.startsWith('~')) return false;
    // 글자로 먼저 걸러 네트워크 경로(\\서버\공유)에는 접속조차 하지 않습니다.
    // CI의 Linux에서도 같은 결과가 나오도록 Windows 규칙으로 해석합니다.
    if (!isInsideFolder(this.#folder, win32.resolve(this.#folder, path))) return false;
    return isInsideFolder(this.#folder, await realPathOfExisting(resolve(this.#folder, path)));
  }

  /** `base` 아래에서 찾는 패턴입니다. 위로 올라가거나 다른 위치에서 시작하는 패턴은 막습니다. */
  async allowsPattern(base: string, pattern: string): Promise<boolean> {
    if (
      isAbsolute(pattern) ||
      pattern.startsWith('~') ||
      /(^|[\\/{,])\.\.([\\/},]|$)/.test(pattern)
    ) {
      return false;
    }
    return (
      (await this.allowsPath(base)) &&
      (await this.allowsPath(resolve(this.#folder, base, fixedPart(pattern))))
    );
  }
}

/** 아직 없는 경로면 존재하는 가장 가까운 상위 폴더의 실제 경로입니다. */
async function realPathOfExisting(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    const isMissing =
      error instanceof Error &&
      'code' in error &&
      (error.code === 'ENOENT' || error.code === 'ENOTDIR');
    // 권한이 없거나 링크가 꼬인 경로는 확인할 수 없으므로 거부하게 합니다.
    if (!isMissing || dirname(path) === path) throw error;
    return realPathOfExisting(dirname(path));
  }
}
