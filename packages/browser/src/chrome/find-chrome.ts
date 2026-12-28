import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

const PATHS: Partial<Record<NodeJS.Platform, readonly string[]>> = {
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  linux: ['/opt/google/chrome/chrome'],
};

/** 이 PC에 Chrome이 있는지 봅니다. 실행은 Playwright가 같은 위치에서 합니다. */
export function hasChrome(env = process.env, platform = process.platform): boolean {
  const paths =
    platform === 'win32'
      ? [env['LOCALAPPDATA'], env['PROGRAMFILES'], env['PROGRAMFILES(X86)']]
          .filter((root) => root !== undefined && root !== '')
          .map((root) => win32.join(root ?? '', 'Google/Chrome/Application/chrome.exe'))
      : (PATHS[platform] ?? []);
  return paths.some((path) => existsSync(path));
}
