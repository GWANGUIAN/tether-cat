import {
  createSdkMcpServer,
  type McpSdkServerConfigWithInstance,
  tool,
} from '@anthropic-ai/claude-agent-sdk';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { type AgentRunRequest, type AgentTool, runAgentTool } from '@tethercat/core';
import { z } from 'zod';

const SERVER = 'tethercat';
/** 외부 서버가 입력 형식을 정한 도구입니다. */
const CONNECTOR_SERVER = 'connectors';
/** 승인을 기다리는 시간과 실행 시간을 더한 것보다 깁니다. 제한 시간은 `core`가 관리합니다. */
const TOOL_TIMEOUT_MS = 60 * 60_000;

/** SDK가 앱의 도구를 부를 때 쓰는 이름입니다. */
export const appToolName = ({ name, jsonSchema }: Pick<AgentTool, 'name' | 'jsonSchema'>) =>
  `mcp__${jsonSchema ? CONNECTOR_SERVER : SERVER}__${name}`;

const extraSchema = z.object({ signal: z.instanceof(AbortSignal) });

export interface AppToolOptions extends Pick<AgentRunRequest, 'tools' | 'authorize'> {
  /** 실행 전체가 끝나면 울립니다. */
  runSignal: AbortSignal;
  onError: (error: unknown) => void;
}

/** SDK가 부르는 이름으로 앱의 도구를 찾습니다. */
export function findAppTool(tools: readonly AgentTool[], sdkName: string): AgentTool | undefined {
  return tools.find((candidate) => appToolName(candidate) === sdkName);
}

/** 앱의 도구를 SDK 도구로 바꿉니다. 권한은 `runAgentTool`이 실행하기 직전에 확인합니다. */
export function createAppTools({ tools, authorize, runSignal, onError }: AppToolOptions) {
  const call = async (appTool: AgentTool, input: unknown, callSignal: AbortSignal) => {
    const signal = AbortSignal.any([runSignal, callSignal]);
    try {
      const { text, isError = false } = await runAgentTool(appTool, input, { authorize, signal });
      return { content: [{ type: 'text' as const, text }], isError };
    } catch (error) {
      onError(error);
      const text = '도구를 실행하는 중에 문제가 생겼습니다.';
      return { content: [{ type: 'text' as const, text }], isError: true };
    }
  };
  const server = createSdkMcpServer({
    name: SERVER,
    alwaysLoad: true,
    timeout: TOOL_TIMEOUT_MS,
    tools: tools
      .filter(({ jsonSchema }) => !jsonSchema)
      .map((appTool) =>
        tool(appTool.name, appTool.description, appTool.inputSchema.shape, (input, extra) =>
          call(appTool, input, extraSchema.parse(extra).signal),
        ),
      ),
  });
  const external = tools.filter(({ jsonSchema }) => jsonSchema);
  return {
    [SERVER]: server,
    ...(external.length > 0 && { [CONNECTOR_SERVER]: createExternalServer(external, call) }),
  };
}

type Call = (
  tool: AgentTool,
  input: unknown,
  signal: AbortSignal,
) => Promise<{ content: { type: 'text'; text: string }[]; isError: boolean }>;

/** 외부 서버의 JSON 스키마는 zod로 옮기면 달라질 수 있어, 받은 그대로 알리는 서버를 만듭니다. */
function createExternalServer(
  tools: readonly AgentTool[],
  call: Call,
): McpSdkServerConfigWithInstance {
  const config = createSdkMcpServer({
    name: CONNECTOR_SERVER,
    alwaysLoad: true,
    timeout: TOOL_TIMEOUT_MS,
    tools: [],
  });
  const { server } = config.instance;
  server.registerCapabilities({ tools: {} });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map(({ name, description, jsonSchema }) => ({
      name,
      description,
      inputSchema: { ...jsonSchema, type: 'object' as const },
    })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }, { signal }) => {
    const found = tools.find(({ name }) => name === params.name);
    if (!found) throw new Error('unknown tool');
    return call(found, params.arguments ?? {}, signal);
  });
  return config;
}
