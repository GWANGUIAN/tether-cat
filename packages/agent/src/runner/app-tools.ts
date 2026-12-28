import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk';
import { type AgentRunRequest, type AgentTool, runAgentTool } from '@tethercat/core';
import { z } from 'zod';

const SERVER = 'tethercat';
/** 승인을 기다리는 시간과 실행 시간을 더한 것보다 깁니다. 제한 시간은 `core`가 관리합니다. */
const TOOL_TIMEOUT_MS = 60 * 60_000;

/** SDK가 앱의 도구를 부를 때 쓰는 이름입니다. */
export const appToolName = (name: string) => `mcp__${SERVER}__${name}`;

const extraSchema = z.object({ signal: z.instanceof(AbortSignal) });

export interface AppToolOptions extends Pick<AgentRunRequest, 'tools' | 'authorize'> {
  /** 실행 전체가 끝나면 울립니다. */
  runSignal: AbortSignal;
  onError: (error: unknown) => void;
}

/** SDK가 부르는 이름으로 앱의 도구를 찾습니다. */
export function findAppTool(tools: readonly AgentTool[], sdkName: string): AgentTool | undefined {
  return tools.find((candidate) => appToolName(candidate.name) === sdkName);
}

/** 앱의 도구를 SDK 도구로 바꿉니다. 권한은 `runAgentTool`이 실행하기 직전에 확인합니다. */
export function createAppTools({ tools, authorize, runSignal, onError }: AppToolOptions) {
  const server = createSdkMcpServer({
    name: SERVER,
    alwaysLoad: true,
    timeout: TOOL_TIMEOUT_MS,
    tools: tools.map((appTool) =>
      tool(appTool.name, appTool.description, appTool.inputSchema.shape, async (input, extra) => {
        const signal = AbortSignal.any([runSignal, extraSchema.parse(extra).signal]);
        try {
          const result = await runAgentTool(appTool, input, { authorize, signal });
          const { text, isError = false } = result;
          return { content: [{ type: 'text', text }], isError };
        } catch (error) {
          onError(error);
          const text = '도구를 실행하는 중에 문제가 생겼습니다.';
          return { content: [{ type: 'text', text }], isError: true };
        }
      }),
    ),
  });
  return { [SERVER]: server };
}
