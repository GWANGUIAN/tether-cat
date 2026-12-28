import { realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, resolve, win32 } from 'node:path';
import { isInsideFolder } from './folder-policy.js';

/** `**`나 `*` 앞의 고정된 부분입니다. 링크를 거쳐 밖으로 나가는지 확인할 때 씁니다. */
const fixedPart = (pattern: string) => pattern.split(/[*?[{(!]/, 1)[0] ?? '';

const DEVICE_NAME = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i;

/**
 * 프로그램마다 다르게 읽는 경로입니다. 앞뒤 공백과 `~`는 SDK가, 끝의 점과 공백은 Windows가 바꾸고,
 * `a.txt:b`는 파일 안의 숨은 내용을, `NUL`은 장치를 가리킵니다. 확인한 곳과 실제로 여는 곳이
 * 달라지므로 받지 않습니다.
 */
function isAmbiguous(path: string): boolean {
  return (
    path !== path.trim() ||
    path.startsWith('~') ||
    // oxlint-disable-next-line no-control-regex
    /[\u0000-\u001f]/.test(path) ||
    path.replace(/^[a-z]:/i, '').includes(':') ||
    path
      .split(/[\\/]/)
      .some((part) => (!/^\.{1,2}$/.test(part) && /[. ]$/.test(part)) || DEVICE_NAME.test(part))
  );
}

/** 작업 폴더 하나의 접근 범위입니다. `folder`는 링크를 모두 푼 실제 경로여야 합니다. */
export class FileAccess {
  readonly folder: string;

  constructor(folder: string) {
    this.folder = folder;
  }

  /**
   * 폴더 안이면 링크를 모두 푼 실제 경로를, 아니면 `undefined`를 돌려줍니다. 없는 파일도 폴더 안이면
   * 허용합니다. 확인한 곳과 여는 곳이 같도록 도구에는 받은 경로 대신 이 값을 넘깁니다.
   */
  async resolvePath(path: string): Promise<string | undefined> {
    if (isAmbiguous(path)) return undefined;
    // 글자로 먼저 걸러 네트워크 경로(\\서버\공유)에는 접속조차 하지 않습니다.
    // CI의 Linux에서도 같은 결과가 나오도록 Windows 규칙으로 해석합니다.
    if (!isInsideFolder(this.folder, win32.resolve(this.folder, path))) return undefined;
    const real = await resolveExisting(resolve(this.folder, path));
    return isInsideFolder(this.folder, real) ? real : undefined;
  }

  async allowsPath(path: string): Promise<boolean> {
    return (await this.resolvePath(path)) !== undefined;
  }

  /** `base` 아래에서 찾는 패턴입니다. 위로 올라가거나 다른 위치에서 시작하는 패턴은 막습니다. */
  async allowsPattern(base: string, pattern: string): Promise<boolean> {
    if (
      isAbsolute(pattern) ||
      win32.isAbsolute(pattern) ||
      isAmbiguous(fixedPart(pattern)) ||
      /(^|[\\/{,])\.\.([\\/},]|$)/.test(pattern)
    ) {
      return false;
    }
    return (
      (await this.allowsPath(base)) &&
      (await this.allowsPath(resolve(this.folder, base, fixedPart(pattern))))
    );
  }

  /** 화면에 보일, 폴더에서의 위치입니다. `resolvePath`의 결과를 넣습니다. */
  relative(realPath: string): string {
    return win32.relative(this.folder, realPath).replaceAll('\\', '/');
  }
}

/** 아직 없는 경로면 존재하는 가장 가까운 상위 폴더까지만 링크를 풉니다. */
async function resolveExisting(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    const isMissing =
      error instanceof Error &&
      'code' in error &&
      (error.code === 'ENOENT' || error.code === 'ENOTDIR');
    // 권한이 없거나 링크가 꼬인 경로는 확인할 수 없으므로 거부하게 합니다.
    if (!isMissing || dirname(path) === path) throw error;
    return join(await resolveExisting(dirname(path)), basename(path));
  }
}
