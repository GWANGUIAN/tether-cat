import { realpathSync } from 'node:fs';

/** 링크를 푼 실제 경로입니다. 아직 없는 폴더는 적은 그대로 씁니다. */
export function realPathOf(path: string): string {
  try {
    // `realpathSync`는 디스크에 적힌 대소문자로 바꾸지 않습니다.
    return realpathSync.native(path);
  } catch {
    return path;
  }
}
