import { execFileSync } from 'node:child_process';
import { homedir, hostname } from 'node:os';
import { join } from 'node:path';
import { macPathRules } from '@tethercat/core';
import { tr } from '@tethercat/protocol';
import type { Platform } from '../platform.js';
import { realPathOf } from '../real-paths.js';
import { startBrowserLogin } from './browser-login.js';
import { startTerminalLogin } from './terminal-login.js';
import { useShellPath } from './shell-path.js';

const SYSTEM_FOLDERS = [
  '/System',
  '/Library',
  '/Applications',
  '/usr',
  '/bin',
  '/sbin',
  '/etc',
  '/var',
  '/tmp',
  '/private',
  '/opt',
  '/cores',
  '/dev',
  '/Network',
];
/** 로그인 값이나 앱의 설정이 있는, 사용자 폴더 안의 폴더입니다. */
const PERSONAL_FOLDERS = [
  'Library',
  'Applications',
  '.ssh',
  '.gnupg',
  '.aws',
  '.azure',
  '.kube',
  '.docker',
  '.config',
  '.claude',
  '.Trash',
];

/** 링크로 바꿔 둔 폴더는 링크의 위치와 가리키는 곳을 모두 막습니다. */
const withRealPaths = (paths: string[]) => [...new Set([...paths, ...paths.map(realPathOf)])];

export const macos: Platform = {
  id: 'macos',
  pathRules: macPathRules,
  protectedFolders: (data) => {
    const home = realPathOf(homedir());
    return {
      system: withRealPaths(SYSTEM_FOLDERS),
      home,
      personal: withRealPaths(PERSONAL_FOLDERS.map((name) => join(home, name))),
      mounts: ['/Volumes'],
      // iCloud Drive는 `Library` 안에 있지만 사용자가 문서를 두는 곳입니다.
      drives: withRealPaths([join(home, 'Library/Mobile Documents/com~apple~CloudDocs')]),
      data: realPathOf(data),
    };
  },
  computerName,
  claudeFile: 'claude',
  login: { browser: startBrowserLogin, console: startTerminalLogin },
  prepareEnvironment: useShellPath,
  // Apple 칩용만 배포합니다.
  ...(process.arch === 'arm64' && { releaseFile: 'macos' as const }),
  closeOnlyHides: true,
  messages: {
    encryptionUnavailable: tr(
      '키체인을 쓸 수 없어 기기 키를 저장하지 않았습니다. 키체인 접근을 묻는 창에서 허용하고 다시 시도해 주세요.',
      'The device key wasn’t saved because the keychain isn’t available. Allow keychain access when asked, then try again.',
    ),
    folderDenied: tr(
      'macOS가 이 폴더를 막고 있습니다. PC의 시스템 설정 > 개인정보 보호 및 보안 > 파일 및 폴더에서 테더캣을 허용한 뒤 다시 시도해 주세요.',
      'macOS is blocking this folder. On your PC, allow TetherCat in System Settings > Privacy & Security > Files & Folders, then try again.',
    ),
    folderUnanswered: tr(
      'PC 화면에 폴더 접근을 묻는 창이 떠 있을 수 있습니다. PC에서 허용한 뒤 다시 시도해 주세요.',
      'Your PC may be showing a request for folder access. Allow it on your PC, then try again.',
    ),
  },
};

/** 시스템 설정에서 정한 이름입니다. `hostname`은 한글을 빼고 `.local`을 붙입니다. */
function computerName(): string {
  try {
    const name = execFileSync('/usr/sbin/scutil', ['--get', 'ComputerName'], {
      encoding: 'utf8',
      timeout: 2_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (name !== '') return name;
  } catch {
    // 이름을 정하지 않은 맥입니다.
  }
  return hostname().replace(/\.local$/, '');
}
