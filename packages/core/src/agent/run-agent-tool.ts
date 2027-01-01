import { AppErrorException } from '@tethercat/protocol';
import { refusalForAgent } from '../approvals/refusal.js';
import type { AgentRunRequest } from '../ports/agent-runner.js';
import type { AgentTool, AgentToolResult } from './agent-tool.js';

export interface RunAgentToolOptions extends Pick<AgentRunRequest, 'authorize'> {
  signal: AbortSignal;
}

/**
 * 앱의 도구를 실행하는 유일한 길입니다. 권한을 확인한 바로 그 입력으로만 실행합니다. 예상한 실패는
 * 에이전트에게 글로 알리고, 나머지는 던집니다.
 */
export async function runAgentTool(
  tool: AgentTool,
  rawInput: unknown,
  { authorize, signal }: RunAgentToolOptions,
): Promise<AgentToolResult> {
  // 승인을 기다리는 동안 밖에서 바꿔도 보여 준 내용대로 실행합니다.
  const input: unknown = structuredClone(rawInput);
  try {
    const call = await tool.inspect(input, { signal });
    const { risk, title, site, grantTarget } = call;
    const authorization = await authorize({
      risk,
      title,
      preview: () => call.preview(),
      ...(site !== undefined && { site }),
      ...(grantTarget && { grantTarget }),
      ...(!tool.staysLocal && { outgoing: JSON.stringify(input) }),
      signal,
    });
    if (authorization.outcome !== 'allowed') {
      return { text: refusalForAgent(authorization), isError: true };
    }
    if (signal.aborted) return { text: refusalForAgent({ outcome: 'cancelled' }), isError: true };
    return await call.execute(authorization.by);
  } catch (error) {
    if (error instanceof AppErrorException) return { text: error.appError.message, isError: true };
    throw error;
  }
}
