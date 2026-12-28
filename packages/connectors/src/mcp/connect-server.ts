import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import {
  CallToolResultSchema,
  ElicitRequestSchema,
  type ElicitResult,
  ListToolsResultSchema,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js';
import type { AgentToolResult } from '@tethercat/core';
import { homedir } from 'node:os';
import { toResult } from './to-result.js';

const CONNECT_TIMEOUT_MS = 15_000;
const CALL_TIMEOUT_MS = 5 * 60_000;
/** 끝없이 이어지는 목록을 받지 않습니다. */
const MAX_PAGES = 10;

export type ServerTarget =
  | {
      kind: 'remote';
      url: string;
      headers?: Readonly<Record<string, string>>;
      fetch: typeof globalThis.fetch;
    }
  | { kind: 'local'; command: string; args: readonly string[] };

export interface CallOptions {
  signal: AbortSignal;
  /** 사용자가 이 호출의 내용을 보고 승인했습니다. */
  isApproved: boolean;
}

export interface ServerConnection {
  tools: readonly Tool[];
  call(
    tool: string,
    input: Record<string, unknown>,
    options: CallOptions,
  ): Promise<AgentToolResult>;
  close(): Promise<void>;
}

/** MCP 서버에 연결해 도구 목록을 받습니다. 연결하지 못하면 던집니다. */
export async function connectServer(target: ServerTarget): Promise<ServerConnection> {
  const client = new Client(
    { name: 'tethercat', version: '1.0.0' },
    { capabilities: { elicitation: { form: {} } } },
  );
  let running = 0;
  let approved = 0;
  // 서비스가 실행 직전에 다시 묻는 확인입니다. 사용자가 방금 승인한 호출만 있을 때 받아들이고, 새로
  // 적어야 하는 것이 있으면 대신 답하지 않습니다.
  client.setRequestHandler(ElicitRequestSchema, async ({ params }): Promise<ElicitResult> => {
    const isConfirmation =
      'requestedSchema' in params && Object.keys(params.requestedSchema.properties).length === 0;
    return isConfirmation && approved > 0 && approved === running
      ? { action: 'accept', content: {} }
      : { action: 'decline' };
  });
  const close = async () => {
    await client.close();
  };
  try {
    const signal = AbortSignal.timeout(CONNECT_TIMEOUT_MS);
    await client.connect(createTransport(target), { signal, timeout: CONNECT_TIMEOUT_MS });
    const tools = await listTools(client, signal);
    return {
      tools,
      close,
      call: async (name, input, { signal: callSignal, isApproved }) => {
        running += 1;
        if (isApproved) approved += 1;
        try {
          return toResult(
            await client.request(
              { method: 'tools/call', params: { name, arguments: input } },
              CallToolResultSchema,
              { signal: callSignal, timeout: CALL_TIMEOUT_MS },
            ),
          );
        } finally {
          running -= 1;
          if (isApproved) approved -= 1;
        }
      },
    };
  } catch (error) {
    await close().catch(() => {
      // 연결하지 못한 이유를 알리는 것이 먼저입니다.
    });
    throw error;
  }
}

function createTransport(target: ServerTarget): Transport {
  const transport =
    target.kind === 'remote'
      ? new StreamableHTTPClientTransport(new URL(target.url), {
          fetch: target.fetch,
          redirectPolicy: 'follow',
          requestInit: { redirect: 'error', ...(target.headers && { headers: target.headers }) },
        })
      : // 환경 변수를 따로 넘기지 않으면 SDK가 꼭 필요한 것만 넘깁니다.
        new StdioClientTransport({
          command: target.command,
          args: [...target.args],
          cwd: homedir(),
          stderr: 'ignore',
        });
  return transport;
}

async function listTools(client: Client, signal: AbortSignal): Promise<Tool[]> {
  const tools: Tool[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await client.request(
      { method: 'tools/list', ...(cursor !== undefined && { params: { cursor } }) },
      ListToolsResultSchema,
      { signal },
    );
    tools.push(...result.tools);
    cursor = result.nextCursor;
    if (cursor === undefined) break;
  }
  return tools;
}
