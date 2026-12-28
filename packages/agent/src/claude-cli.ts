import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { z } from 'zod';
import { createClaudeEnv } from './claude-env.js';

const COMMAND_TIMEOUT_MS = 30_000;

export interface ClaudeRuntime {
  /** 수정하지 않은 공식 실행 파일의 위치 */
  executable: string;
  /** TetherCat만 쓰는 `CLAUDE_CONFIG_DIR`. 로그인 값은 실행 파일이 이곳에 저장하고 앱은 읽지 않습니다. */
  configDir: string;
}

/**
 * - `browser`: 실행 파일이 기본 브라우저를 엽니다.
 * - `console`: 명령 창을 띄웁니다. 브라우저가 열리지 않을 때 주소와 코드를 사용자와 공식 실행 파일만
 *   주고받게 하려는 것입니다.
 */
export type LoginMode = 'browser' | 'console';

export interface LoginProcess {
  /** 정상으로 끝나면 `true`입니다. */
  finished: Promise<boolean>;
  cancel(): void;
}

export type ClaudeAccount = { signedIn: false } | { signedIn: true; email?: string; plan?: string };

/** 로그인에 쓰는 공식 실행 파일의 명령입니다. */
export interface ClaudeCli {
  readAccount(): Promise<ClaudeAccount>;
  startLogin(mode: LoginMode): LoginProcess;
  logout(): Promise<void>;
}

const authStatusSchema = z.object({
  loggedIn: z.boolean(),
  authMethod: z.string(),
  email: z.string().nullish(),
  subscriptionType: z.string().nullish(),
});

export function createClaudeCli({ executable, configDir }: ClaudeRuntime): ClaudeCli {
  const env = createClaudeEnv(process.env, configDir);

  const run = (args: string[]) =>
    new Promise<{ exitCode: number; stdout: string }>((resolve, reject) => {
      execFile(
        executable,
        args,
        { env, windowsHide: true, timeout: COMMAND_TIMEOUT_MS },
        (error, stdout) => {
          if (!error) resolve({ exitCode: 0, stdout });
          else if (typeof error.code === 'number') resolve({ exitCode: error.code, stdout });
          // 원래 오류에는 출력이 들어 있을 수 있어 넘기지 않습니다.
          else reject(new Error(`claude ${args.join(' ')}: ${error.code ?? 'killed'}`));
        },
      );
    });

  return {
    readAccount: async () => {
      // 로그인하지 않았으면 종료 코드가 1이지만 출력 형식은 같습니다.
      const { stdout } = await run(['auth', 'status']);
      return parseAuthStatus(stdout);
    },
    startLogin: (mode) =>
      watchLogin(
        mode === 'console'
          ? spawnConsoleLogin(executable, env)
          : // 출력에는 로그인 주소가 있으므로 받지 않습니다.
            spawn(executable, ['auth', 'login', '--claudeai'], {
              env,
              windowsHide: true,
              stdio: 'ignore',
            }),
        mode,
      ),
    logout: async () => {
      const { exitCode } = await run(['auth', 'logout']);
      if (exitCode !== 0) throw new Error(`claude auth logout: ${String(exitCode)}`);
    },
  };
}

export function parseAuthStatus(stdout: string): ClaudeAccount {
  const status = authStatusSchema.parse(JSON.parse(stdout));
  // API 키 같은 다른 인증은 쓰지 않습니다.
  if (!status.loggedIn || status.authMethod !== 'claude.ai') return { signedIn: false };
  return {
    signedIn: true,
    ...(status.email && { email: status.email }),
    ...(status.subscriptionType && { plan: status.subscriptionType }),
  };
}

function spawnConsoleLogin(executable: string, env: Record<string, string>): ChildProcess {
  // `start`만 새 명령 창에 입력을 연결해 줍니다. 경로의 기호가 명령으로 읽히지 않게 변수로 넘깁니다.
  return spawn(
    'cmd.exe',
    ['/d', '/c', 'start "TetherCat - Claude" /wait "%TETHERCAT_CLAUDE%" auth login --claudeai'],
    {
      env: { ...env, TETHERCAT_CLAUDE: executable },
      windowsHide: true,
      windowsVerbatimArguments: true,
      stdio: 'ignore',
    },
  );
}

function watchLogin(child: ChildProcess, mode: LoginMode): LoginProcess {
  const finished = new Promise<boolean>((resolve) => {
    child.once('error', () => resolve(false));
    child.once('exit', (code) => resolve(code === 0));
  });
  return {
    finished,
    cancel: () => {
      if (mode === 'console' && child.pid !== undefined && child.exitCode === null) {
        // 명령 창은 `start`가 따로 띄운 프로세스라 함께 끝내야 합니다.
        const kill = spawn('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
          windowsHide: true,
          stdio: 'ignore',
        });
        kill.once('error', () => child.kill());
      } else {
        child.kill();
      }
    },
  };
}
