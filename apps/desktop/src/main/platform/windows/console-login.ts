import { spawn } from 'node:child_process';
import { type LoginCommand, type LoginProcess, watchLogin } from '@tethercat/agent';
import { tr } from '@tethercat/protocol';

/** 새 명령 창에서 로그인합니다. */
export function startConsoleLogin({ executable, args, env }: LoginCommand): LoginProcess {
  // `start`만 새 명령 창에 입력을 연결해 줍니다. 경로의 기호가 명령으로 읽히지 않게 변수로 넘깁니다.
  const child = spawn(
    'cmd.exe',
    [
      '/d',
      '/c',
      tr(
        `start "Claude 로그인" /wait "%TETHERCAT_CLAUDE%" ${args.join(' ')}`,
        `start "Claude sign-in" /wait "%TETHERCAT_CLAUDE%" ${args.join(' ')}`,
      ),
    ],
    {
      env: { ...env, TETHERCAT_CLAUDE: executable },
      windowsHide: true,
      windowsVerbatimArguments: true,
      stdio: 'ignore',
    },
  );
  return watchLogin(child, () => {
    if (child.pid === undefined || child.exitCode !== null) return;
    // 명령 창은 `start`가 따로 띄운 프로세스라 함께 끝내야 합니다.
    const kill = spawn('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    kill.once('error', () => child.kill());
  });
}
