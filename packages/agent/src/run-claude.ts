import { execFile } from 'node:child_process';
import { createClaudeEnv } from './claude-env.js';

export interface ClaudeRuntime {
  /** 수정하지 않은 공식 실행 파일의 위치 */
  executable: string;
  /** TetherCat만 쓰는 `CLAUDE_CONFIG_DIR`. 로그인 값은 실행 파일이 이곳에 저장하고 앱은 읽지 않습니다. */
  configDir: string;
}

const COMMAND_TIMEOUT_MS = 30_000;

/** 공식 실행 파일의 명령을 끝날 때까지 실행합니다. 출력에는 계정 메일이 있을 수 있어 기록하지 않습니다. */
export function runClaude(
  { executable, configDir }: ClaudeRuntime,
  args: readonly string[],
  cwd?: string,
): Promise<{ exitCode: number; stdout: string }> {
  const env = createClaudeEnv(process.env, configDir);
  return new Promise((resolve, reject) => {
    execFile(
      executable,
      args,
      { env, windowsHide: true, timeout: COMMAND_TIMEOUT_MS, ...(cwd !== undefined && { cwd }) },
      (error, stdout) => {
        if (!error) resolve({ exitCode: 0, stdout });
        else if (typeof error.code === 'number') resolve({ exitCode: error.code, stdout });
        // 원래 오류에는 출력이 들어 있을 수 있어 넘기지 않습니다.
        else reject(new Error(`claude ${args.slice(0, 2).join(' ')}: ${error.code ?? 'killed'}`));
      },
    );
  });
}
