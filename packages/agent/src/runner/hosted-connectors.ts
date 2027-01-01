import type {
  ElicitationRequest,
  ElicitationResult,
  McpServerConfig,
  Query,
} from '@anthropic-ai/claude-agent-sdk';
import type { HostedConnector } from '@tethercat/core';
import type { StepKind } from '@tethercat/protocol';
import { z } from 'zod';
import type { InspectedCall } from './inspected-call.js';

const CONNECT_TIMEOUT_MS = 15_000;
const POLL_MS = 200;
/** 승인을 기다리는 시간은 훅에서 쓰므로 실제 실행 시간만 봅니다. */
const TOOL_TIMEOUT_MS = 5 * 60_000;

const inputSchema = z.record(z.string(), z.unknown());

export interface RunningTool {
  name: string;
  isApproved: boolean;
}

export interface HostedTool {
  kind: StepKind;
  label(input: unknown): string;
  inspect(input: unknown): InspectedCall;
}

const prefixOf = ({ key }: HostedConnector) => `mcp__${key}__`;

export const isHostedTool = (connectors: readonly HostedConnector[], name: string): boolean =>
  connectors.some((connector) => name.startsWith(prefixOf(connector)));

/** SDK가 부르는 이름으로 claude.ai 커넥터의 도구를 찾습니다. */
export function findHostedTool(
  connectors: readonly HostedConnector[],
  name: string,
): HostedTool | undefined {
  const connector = connectors.find((candidate) => name.startsWith(prefixOf(candidate)));
  if (!connector) return undefined;
  const tool = name.slice(prefixOf(connector).length);
  return {
    kind: 'connector',
    label: (input) => connector.inspect(tool, input).label,
    inspect: (raw) => {
      const input = inputSchema.parse(raw);
      const { label: _, ...call } = connector.inspect(tool, input);
      const grantTarget = { id: `connector ${connector.key}`, label: connector.name };
      return { ...call, grantTarget, input };
    },
  };
}

/** 고른 claude.ai 커넥터만 실행에 연결합니다. 계정의 나머지 커넥터는 `strictMcpConfig`가 막습니다. */
export class HostedConnections {
  readonly #connectors: readonly HostedConnector[];
  readonly #onError: (error: unknown) => void;

  constructor(connectors: readonly HostedConnector[], onError: (error: unknown) => void) {
    this.#connectors = connectors;
    this.#onError = onError;
  }

  get count(): number {
    return this.#connectors.length;
  }

  get servers(): Record<string, McpServerConfig> {
    return Object.fromEntries(
      this.#connectors.map(({ key, server }) => [key, toServerConfig(server)]),
    );
  }

  /** 연결하지 못해도 작업은 시작합니다. 던지지 않습니다. */
  async waitUntilReady(query: Query): Promise<void> {
    if (this.count === 0) return;
    const deadline = Date.now() + CONNECT_TIMEOUT_MS;
    try {
      while (Date.now() < deadline) {
        const statuses = await this.#read(query);
        if (statuses.every(({ status }) => status !== undefined && status !== 'pending')) break;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
      await this.report(query);
    } catch (error) {
      this.#onError(error);
    }
  }

  async report(query: Query): Promise<void> {
    try {
      for (const { connector, status } of await this.#read(query)) {
        if (status === 'connected') connector.onStatus('connected');
        else connector.onStatus(status === 'needs-auth' ? 'auth_required' : 'error');
      }
    } catch (error) {
      this.#onError(error);
    }
  }

  /**
   * 서비스가 실행하기 전에 한 번 더 묻는 확인입니다. 사용자가 방금 승인한 호출이 그 서비스에서 실행
   * 중이고 더 적을 것이 없을 때만 받아들입니다. 서버가 새로 묻는 내용에는 대신 답하지 않습니다.
   */
  async answer(
    { serverName, mode, requestedSchema }: ElicitationRequest,
    running: readonly RunningTool[],
  ): Promise<ElicitationResult> {
    const calls = running.filter(({ name }) => name.startsWith(`mcp__${serverName}__`));
    // 어느 호출의 확인인지 알 수 없으므로, 승인하지 않은 호출이 섞여 있으면 답하지 않습니다.
    const isApproved = calls.length > 0 && calls.every((call) => call.isApproved);
    const properties = z
      .object({ properties: z.record(z.string(), z.unknown()).default({}) })
      .safeParse(requestedSchema ?? {});
    const needsNothing = properties.success && Object.keys(properties.data.properties).length === 0;
    return mode !== 'url' && isApproved && needsNothing
      ? { action: 'accept', content: {} }
      : { action: 'decline' };
  }

  async #read(query: Query) {
    const statuses = new Map((await query.mcpServerStatus()).map((s) => [s.name, s.status]));
    return this.#connectors.map((connector) => ({
      connector,
      status: statuses.get(connector.key),
    }));
  }
}

/** SDK는 이 형식을 받지만 `mcpServers`의 타입에는 빠져 있습니다(ADR 0013). */
function toServerConfig(server: HostedConnector['server']): McpServerConfig {
  const config: unknown = { type: 'claudeai-proxy', ...server, timeout: TOOL_TIMEOUT_MS };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return config as McpServerConfig;
}
