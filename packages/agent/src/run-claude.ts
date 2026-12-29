import { execFile } from 'node:child_process';
import type { ClaudeRuntime } from './claude-cli.js';
import { createClaudeEnv } from './claude-env.js';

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
