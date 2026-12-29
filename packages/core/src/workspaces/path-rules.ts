import { type PlatformPath, posix, win32 } from 'node:path';

/**
 * 운영체제마다 다른 경로의 규칙입니다. 앱이 시작할 때 하나를 골라 넘기며, `core`는 어느 운영체제인지
 * 모릅니다.
 */
export interface PathRules {
  readonly path: Pick<
    PlatformPath,
    'resolve' | 'relative' | 'isAbsolute' | 'basename' | 'dirname' | 'parse' | 'sep'
  >;
  /**
   * 프로그램마다 다르게 읽는 경로입니다. 확인한 곳과 실제로 여는 곳이 달라지므로 받지 않습니다.
   * 앞뒤 공백과 `~`는 SDK가 바꿉니다.
   */
  isAmbiguous(path: string): boolean;
  /** 같은 폴더를 다른 이름으로 부르는 특별한 표기가 아닌, 평범한 절대 경로입니다. */
  isPlain(path: string): boolean;
  /**
   * 디스크에 따라 같은 이름이 될 수 있는 표기를 하나로 바꿉니다. 막을 때만 씁니다. 허용할 때 쓰면 대소문자를
   * 구분하는 디스크에서 다른 폴더까지 열립니다.
   */
  fold(path: string): string;
}

const DEVICE_NAME = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i;

const isAmbiguousAnywhere = (path: string) =>
  path !== path.trim() ||
  path.startsWith('~') ||
  // oxlint-disable-next-line no-control-regex
  /[\u0000-\u001f]/.test(path);

/** `C:\폴더`와 `\\서버\공유` 경로입니다. */
export const windowsPathRules: PathRules = {
  path: win32,
  // 끝의 점과 공백은 Windows가 지우고, `a.txt:b`는 파일 안의 숨은 내용을, `NUL`은 장치를 가리킵니다.
  isAmbiguous: (path) =>
    isAmbiguousAnywhere(path) ||
    path.replace(/^[a-z]:/i, '').includes(':') ||
    path
      .split(/[\\/]/)
      .some((part) => (!/^\.{1,2}$/.test(part) && /[. ]$/.test(part)) || DEVICE_NAME.test(part)),
  // `\\?\`와 `\\.\`는 이름 비교를 피해 가는 다른 표기입니다.
  isPlain: (path) => win32.isAbsolute(path) && !/^[\\/]{2}[?.][\\/]/.test(path),
  // `win32.relative`가 대소문자를 구분하지 않습니다.
  fold: (path) => path,
};

/** `/Users/이름/폴더` 경로입니다. */
export const macPathRules: PathRules = {
  path: posix,
  // `a.txt/..namedfork/rsrc`는 파일 안의 숨은 내용입니다.
  isAmbiguous: (path) =>
    isAmbiguousAnywhere(path) || path.split('/').some((part) => foldName(part) === '..namedfork'),
  // `/.nofollow/Users/me`와 `/.vol/…`은 실제 경로로 바꿔도 그대로 남아 이름 비교를 피해 갑니다.
  isPlain: (path) => posix.isAbsolute(path) && !posix.resolve(path).startsWith('/.'),
  fold: foldName,
};

/** 외장 디스크(HFS+)가 이름을 비교할 때 무시하는, 보이지 않는 문자입니다. */
const IGNORED = /[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;

/**
 * 대소문자, 한글 자모의 분리(NFD), 보이지 않는 문자가 달라도 같은 이름으로 봅니다. macOS의 디스크는
 * `.huſky`(긴 s)와 `.husky`도 같은 이름으로 봅니다. 소문자로만 바꾸면 놓치므로 대문자를 거칩니다.
 */
export function foldName(name: string): string {
  return name.replace(IGNORED, '').normalize('NFD').toUpperCase().toLowerCase().normalize('NFC');
}
