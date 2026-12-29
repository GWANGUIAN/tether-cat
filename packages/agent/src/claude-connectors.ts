import { type McpServerStatus, query } from '@anthropic-ai/claude-agent-sdk';
import type { ClaudeConnector, ClaudeConnectorDirectory } from '@tethercat/core';
import { readApprovalLink } from './claude-approval-link.js';
import { parseAuthStatus } from './claude-cli.js';
import { type ClaudeRuntime, runClaude } from './run-claude.js';
import { baseOptions } from './runner/base-options.js';
import { silence } from './silence.js';

const TIMEOUT_MS = 20_000;
const POLL_MS = 300;
/** 계정의 커넥터를 받아 올 때까지 목록이 비어 있습니다. */
const EMPTY_WAIT_MS = 5_000;
const PREFIX = /^claude\.ai\s+/;

/**
 * claude.ai 계정의 커넥터를 찾고 승인 화면의 주소를 만듭니다. 공식 실행 파일에 상태만 묻고 메시지를 보내지 않아 한도를 쓰지
 * 않습니다. 여기서 찾은 것 중 사용자가 고른 것만 작업에 넣습니다(ADR 0013).
 */
export function createClaudeConnectorDirectory(
  runtime: ClaudeRuntime,
  scratchFolder: string,
): ClaudeConnectorDirectory {
  return {
    account: async () => {
      const { stdout } = await runClaude(runtime, ['auth', 'status']);
      return parseAuthStatus(stdout);
    },
    approvalLink: (target) =>
      // 폴더의 설정을 읽지 않도록 빈 폴더에서 실행합니다.
      readApprovalLink((args) => runClaude(runtime, args, scratchFolder), target),
    list: async () => {
      const abortController = new AbortController();
      const stopped = Promise.withResolvers<void>();
      const session = query({
        prompt: silence(stopped.promise),
        options: {
          ...baseOptions(runtime, scratchFolder),
          strictMcpConfig: false,
          tools: [],
          persistSession: false,
          abortController,
        },
      });
      const timer = setTimeout(() => abortController.abort(), TIMEOUT_MS);
      try {
        return toConnectors(await waitForServers(() => session.mcpServerStatus()));
      } finally {
        clearTimeout(timer);
        stopped.resolve();
        session.close();
      }
    },
  };
}

async function waitForServers(read: () => Promise<McpServerStatus[]>): Promise<McpServerStatus[]> {
  const startedAt = Date.now();
  for (;;) {
    const servers = await read();
    const elapsed = Date.now() - startedAt;
    const isLoading =
      servers.length === 0
        ? elapsed < EMPTY_WAIT_MS
        : servers.some(({ status }) => status === 'pending');
    if (!isLoading || elapsed > TIMEOUT_MS - 2_000) return servers;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

export function toConnectors(servers: readonly McpServerStatus[]): ClaudeConnector[] {
  return servers.flatMap(({ name, status, config }): ClaudeConnector[] => {
    if (config?.type !== 'claudeai-proxy') return [];
    return [
      {
        id: config.id,
        url: config.url,
        name: name.replace(PREFIX, ''),
        status:
          status === 'connected'
            ? 'connected'
            : status === 'needs-auth'
              ? 'auth_required'
              : 'error',
      },
    ];
  });
}
