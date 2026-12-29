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
 * - `console`: 명령 창이나 터미널을 띄웁니다. 브라우저가 열리지 않을 때 주소와 코드를 사용자와 공식 실행 파일만
 *   주고받게 하려는 것입니다.
 */
export type LoginMode = 'browser' | 'console';

export interface LoginProcess {
  /** 정상으로 끝나면 `true`입니다. */
  finished: Promise<boolean>;
  cancel(): void;
}

export interface LoginCommand {
  executable: string;
  args: string[];
  env: Record<string, string>;
}

/** 로그인 명령을 띄우는 방법입니다. 운영체제마다 달라 PC 앱이 넘깁니다. */
export interface LoginLauncher {
  /** 없으면 실행 파일을 바로 실행합니다. */
  browser?: (command: LoginCommand) => LoginProcess;
  console: (command: LoginCommand) => LoginProcess;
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

export function createClaudeCli(
  { executable, configDir }: ClaudeRuntime,
  login: LoginLauncher,
): ClaudeCli {
  const launcher = { browser: startBrowserLogin, ...login };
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
      launcher[mode]({ executable, args: ['auth', 'login', '--claudeai'], env }),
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

const startBrowserLogin = ({ executable, args, env }: LoginCommand): LoginProcess => {
  // 출력에는 로그인 주소가 있으므로 받지 않습니다.
  const child = spawn(executable, args, { env, windowsHide: true, stdio: 'ignore' });
  return watchLogin(child, () => child.kill());
};

/** 프로세스가 끝나기를 기다립니다. `cancel`은 띄운 방법에 맞게 끝내는 일입니다. */
export function watchLogin(child: ChildProcess, cancel: () => void): LoginProcess {
  const finished = new Promise<boolean>((resolve) => {
    child.once('error', () => resolve(false));
    child.once('exit', (code) => resolve(code === 0));
  });
  return { finished, cancel };
}
