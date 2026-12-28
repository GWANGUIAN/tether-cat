import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk';
import type { AgentRunRequest, AgentTool, AgentToolResult } from '@tethercat/core';
import { AppErrorException } from '@tethercat/protocol';
import { z } from 'zod';

const SERVER = 'tethercat';
/** 승인을 기다리는 시간과 실행 시간을 더한 것보다 깁니다. 제한 시간은 `core`가 관리합니다. */
const TOOL_TIMEOUT_MS = 60 * 60_000;

/** SDK가 앱의 도구를 부를 때 쓰는 이름입니다. */
export const appToolName = (name: string) => `mcp__${SERVER}__${name}`;

const extraSchema = z.object({ signal: z.instanceof(AbortSignal) });

export interface AppToolOptions extends Pick<AgentRunRequest, 'tools' | 'requestApproval'> {
  /** 실행 전체가 끝나면 울립니다. */
  runSignal: AbortSignal;
  onError: (error: unknown) => void;
}

/** SDK가 부르는 이름으로 앱의 도구를 찾습니다. */
export function findAppTool(tools: readonly AgentTool[], sdkName: string): AgentTool | undefined {
  return tools.find((candidate) => appToolName(candidate.name) === sdkName);
}

/** 앱의 도구를 SDK 도구로 바꿉니다. 위험한 도구는 승인을 받은 뒤에만 실행합니다. */
export function createAppTools({ tools, requestApproval, runSignal, onError }: AppToolOptions) {
  const execute = async (
    appTool: AgentTool,
    input: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<AgentToolResult> => {
    if (appTool.risk !== 'none') {
      const outcome = await requestApproval({
        risk: appTool.risk,
        title: appTool.label(input),
        preview: { facts: [], body: JSON.stringify(input, null, 2) },
        signal,
      });
      if (outcome !== 'allowed') return { text: refusals[outcome], isError: true };
    }
    // 승인하는 순간에 중단됐을 수 있습니다.
    if (signal.aborted) return { text: refusals.cancelled, isError: true };
    try {
      return await appTool.execute(input, { signal });
    } catch (error) {
      if (error instanceof AppErrorException)
        return { text: error.appError.message, isError: true };
      onError(error);
      return { text: '도구를 실행하는 중에 문제가 생겼습니다.', isError: true };
    }
  };

  const server = createSdkMcpServer({
    name: SERVER,
    alwaysLoad: true,
    timeout: TOOL_TIMEOUT_MS,
    tools: tools.map((appTool) =>
      tool(appTool.name, appTool.description, appTool.inputSchema.shape, async (input, extra) => {
        const signal = AbortSignal.any([runSignal, extraSchema.parse(extra).signal]);
        const { text, isError = false } = await execute(appTool, input, signal);
        return { content: [{ type: 'text', text }], isError };
      }),
    ),
  });
  return { [SERVER]: server };
}

const refusals = {
  denied:
    '사용자가 거절해 실행하지 않았습니다. 같은 요청을 다시 하지 말고, 남은 일이 있으면 계속하세요.',
  expired:
    '사용자가 제때 응답하지 않아 실행하지 않았습니다. 같은 요청을 다시 하지 말고, 남은 일이 있으면 계속하세요.',
  cancelled: '작업이 중단되어 실행하지 않았습니다.',
};
