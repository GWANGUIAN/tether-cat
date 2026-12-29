import { execFile } from 'node:child_process';
import { userInfo } from 'node:os';
import { createClaudeEnv } from '@tethercat/agent';

const TIMEOUT_MS = 5_000;
const MARK = '__TETHERCAT_PATH__';

/**
 * Finder나 로그인 항목으로 켠 앱은 `PATH`가 짧아 Homebrew나 nvm으로 설치한 `node`, `git`을 찾지
 * 못합니다. 사용자의 셸이 정한 `PATH`만 읽어 옵니다. 다른 변수에는 키가 있을 수 있어 가져오지 않습니다.
 */
export async function useShellPath(): Promise<void> {
  const path = await readShellPath(process.env['SHELL'] ?? userInfo().shell ?? '/bin/zsh');
  if (path !== undefined) process.env['PATH'] = path;
}

/** 셸이 없거나, 멈추거나, 이상한 값을 주면 `undefined`이며 원래 `PATH`를 그대로 씁니다. */
export function readShellPath(shell: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const child = execFile(
      shell,
      ['-ilc', `printf '%s' '${MARK}'; /usr/bin/printenv PATH; printf '%s' '${MARK}'`],
      { env: createClaudeEnv(process.env, ''), timeout: TIMEOUT_MS, killSignal: 'SIGKILL' },
      (_error, stdout) => {
        const path = stdout.split(MARK)[1]?.trim();
        resolve(path !== undefined && /^\/[^\n]*$/.test(path) ? path : undefined);
      },
    );
    // 셸 설정이 입력을 기다리지 않게 합니다.
    child.stdin?.end();
  });
}
