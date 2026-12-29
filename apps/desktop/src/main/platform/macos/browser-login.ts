import { spawn } from 'node:child_process';
import { type LoginCommand, type LoginProcess, watchLogin } from '@tethercat/agent';

/**
 * 표준 입력이 닫히면 로그인을 끝냅니다. 로그인하는 동안 앱이 강제로 끝나도 입력은 닫히므로 Claude
 * 프로세스가 남지 않습니다.
 */
const SCRIPT = `
exec 3<&0
"$0" "$@" </dev/null 3<&- &
login=$!
{ cat <&3 >/dev/null; kill "$login" 2>/dev/null; } &
watcher=$!
wait "$login"
code=$?
kill "$watcher" 2>/dev/null
exit "$code"
`;

export function startBrowserLogin({ executable, args, env }: LoginCommand): LoginProcess {
  // 출력에는 로그인 주소가 있으므로 받지 않습니다.
  const child = spawn('/bin/sh', ['-c', SCRIPT, executable, ...args], {
    env,
    stdio: ['pipe', 'ignore', 'ignore'],
  });
  // 이미 끝난 프로세스의 입력을 닫을 때 나는 오류입니다.
  child.stdin.on('error', () => {});
  return watchLogin(child, () => child.stdin.end());
}
