import type { Options } from '@anthropic-ai/claude-agent-sdk';
import type { ClaudeRuntime } from '../run-claude.js';
import { createClaudeEnv } from '../claude-env.js';

/** 모든 실행에 쓰는 격리 설정입니다. */
export function baseOptions({ executable, configDir }: ClaudeRuntime, folder: string) {
  return {
    cwd: folder,
    env: createClaudeEnv(process.env, configDir),
    pathToClaudeCodeExecutable: executable,
    // 사용자나 폴더의 Claude Code 설정, 훅, CLAUDE.md를 읽지 않습니다.
    settingSources: [],
    // 없으면 claude.ai 계정의 커넥터(Gmail 등)가 저절로 추가됩니다.
    strictMcpConfig: true,
    permissionMode: 'default',
    // `/security-review` 같은 명령은 적힌 셸 명령을 승인 없이 실행합니다.
    extraArgs: { 'disable-slash-commands': null },
    // `canUseTool`까지 왔다면 미리 허용한 호출이 아닙니다.
    canUseTool: async () => ({ behavior: 'deny', message: '허용되지 않은 작업입니다.' }),
  } satisfies Options;
}
