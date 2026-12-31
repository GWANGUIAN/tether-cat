import { spawn } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { LoginCommand, LoginProcess } from '@tethercat/agent';
import { tr } from '@tethercat/protocol';

const POLL_MS = 500;

/** 작은따옴표로 감싸면 셸이 안의 글자를 해석하지 않습니다. */
const quote = (text: string) => `'${text.replaceAll("'", String.raw`'\''`)}'`;

/**
 * 터미널은 앱의 환경이 아니라 사용자의 셸 설정으로 켜집니다. 그곳의 Claude 로그인이나 API 키가 섞이지
 * 않게 지우고, 전용 폴더만 넣습니다. 파일에는 프로세스 번호와 종료 코드만 남깁니다.
 */
export function loginScript(
  { executable, args, env }: LoginCommand,
  files: { pid: string; exit: string },
): string {
  return `#!/bin/sh
trap 'echo 1 > ${quote(files.exit)}; exit 1' HUP TERM
echo $$ > ${quote(files.pid)}
for name in $(/usr/bin/env | /usr/bin/sed -n 's/^\\([A-Za-z_][A-Za-z0-9_]*\\)=.*/\\1/p'); do
  case "$name" in
    [Cc][Ll][Aa][Uu][Dd][Ee]*|[Aa][Nn][Tt][Hh][Rr][Oo][Pp][Ii][Cc]*) unset "$name" ;;
  esac
done
export CLAUDE_CONFIG_DIR=${quote(env['CLAUDE_CONFIG_DIR'] ?? '')}
clear
${[executable, ...args].map(quote).join(' ')}
echo $? > ${quote(files.exit)}
echo
echo ${quote(tr('이 창은 닫아도 됩니다.', 'You can close this window.'))}
`;
}

/** 터미널에서 로그인합니다. 주소와 코드는 사용자와 공식 실행 파일만 주고받습니다. */
export function startTerminalLogin(command: LoginCommand): LoginProcess {
  const folder = mkdtempSync(join(tmpdir(), 'tethercat-login-'));
  const files = { pid: join(folder, 'pid'), exit: join(folder, 'exit') };
  const script = join(folder, tr('Claude 로그인.command', 'Claude sign-in.command'));
  writeFileSync(script, loginScript(command, files));
  chmodSync(script, 0o700);

  let resolve: ((succeeded: boolean) => void) | undefined;
  const finished = new Promise<boolean>((settle) => {
    resolve = settle;
  });
  let isDone = false;
  const finish = (succeeded: boolean) => {
    if (isDone) return;
    isDone = true;
    clearInterval(timer);
    rmSync(folder, { recursive: true, force: true });
    resolve?.(succeeded);
  };
  const timer = setInterval(() => {
    const exit = readNumber(files.exit);
    if (exit !== undefined) finish(exit === 0);
    else {
      const pid = readNumber(files.pid);
      // 창을 강제로 닫으면 종료 코드를 남기지 못합니다.
      if (pid !== undefined && !isRunning(pid)) finish(false);
    }
  }, POLL_MS);
  const open = spawn('/usr/bin/open', ['-b', 'com.apple.Terminal', script], { stdio: 'ignore' });
  open.once('error', () => finish(false));
  open.once('exit', (code) => {
    if (code !== 0) finish(false);
  });
  return {
    finished,
    cancel: () => {
      const pid = readNumber(files.pid);
      // 터미널의 셸은 명령마다 그룹을 따로 만들어, 그룹을 끝내면 Claude까지 끝납니다.
      if (pid !== undefined) signalGroup(pid);
      finish(false);
    },
  };
}

function readNumber(file: string): number | undefined {
  try {
    const value = Number.parseInt(readFileSync(file, 'utf8'), 10);
    return Number.isNaN(value) ? undefined : value;
  } catch {
    // 아직 만들지 않은 파일입니다.
    return undefined;
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function signalGroup(pid: number): void {
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    // 이미 끝났습니다.
  }
}
