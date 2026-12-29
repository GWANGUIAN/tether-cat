import { macPathRules, type PathRules, windowsPathRules } from '../workspaces/path-rules.js';

/** 테스트를 실행하는 컴퓨터의 실제 폴더를 다룰 때 씁니다. CI의 Linux도 macOS와 같은 경로를 씁니다. */
export const hostPathRules: PathRules =
  process.platform === 'win32' ? windowsPathRules : macPathRules;
