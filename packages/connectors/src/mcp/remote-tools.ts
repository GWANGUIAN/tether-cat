import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { type AgentTool, visibleText } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import { AppErrorException } from '@tethercat/protocol';
import { z } from 'zod';
import { type ConnectorRules, inspectCall, isOff } from '../policy/inspect-call.js';
import type { ServerConnection } from './connect-server.js';

const MAX_TOOLS = 200;
const MAX_NAME = 64;
const MAX_DESCRIPTION = 2_000;
const MAX_SCHEMA = 50_000;
const TOOL_NAME = /^[A-Za-z0-9_-]+$/;

const anyInput = z.looseObject({});

/** 서버의 도구를 앱의 도구로 바꿉니다. 위험도와 승인 화면은 앱의 목록이 정합니다. */
export function toAgentTools(
  key: string,
  rules: ConnectorRules,
  connection: ServerConnection,
): AgentTool[] {
  const seen = new Set<string>();
  return connection.tools
    .filter(({ name, inputSchema }) => {
      const isUsable =
        TOOL_NAME.test(name) &&
        `${key}_${name}`.length <= MAX_NAME &&
        !seen.has(name) &&
        !isOff(rules, name) &&
        JSON.stringify(inputSchema).length <= MAX_SCHEMA;
      seen.add(name);
      return isUsable;
    })
    .slice(0, MAX_TOOLS)
    .map((tool) => toAgentTool(key, rules, connection, tool));
}

function toAgentTool(
  key: string,
  rules: ConnectorRules,
  connection: ServerConnection,
  { name, description = '', inputSchema }: Tool,
): AgentTool {
  return {
    name: `${key}_${name}`,
    // 서버가 적은 글입니다. 에이전트에게만 보이고, 승인 화면에는 쓰지 않습니다.
    description: `[${rules.name}] ${visibleText(description).slice(0, MAX_DESCRIPTION)}`,
    inputSchema: anyInput,
    jsonSchema: inputSchema,
    kind: 'connector',
    silent: false,
    // 검색어도 외부 서비스로 나갑니다. 내 정보가 있으면 승인을 받습니다.
    staysLocal: false,
    label: (input) => inspectCall(rules, name, input).label,
    inspect: async (raw, { signal }) => {
      const input = anyInput.parse(raw);
      const { risk, title, preview, refusal } = inspectCall(rules, name, input);
      if (refusal !== undefined) {
        return {
          risk: 'none',
          title,
          preview,
          execute: async () => ({ text: refusal, isError: true }),
        };
      }
      return {
        risk,
        title,
        preview,
        execute: async () => {
          try {
            return await connection.call(name, input, { signal, isApproved: risk !== 'none' });
          } catch (error) {
            if (error instanceof AppErrorException || signal.aborted) throw error;
            return {
              text: tr(
                `${rules.name}: 요청을 처리하지 못했습니다.`,
                `${rules.name}: Couldn’t handle the request.`,
              ),
              isError: true,
            };
          }
        },
      };
    },
  };
}
