import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { AgentToolResult } from '@tethercat/core';

/** 에이전트가 한 번에 읽을 수 있는 양을 넘는 결과는 자릅니다. */
const MAX_LENGTH = 100_000;

/** 도구의 결과를 글로 바꿉니다. 글이 아닌 것은 종류만 알립니다. */
export function toResult({
  content,
  structuredContent,
  isError = false,
}: CallToolResult): AgentToolResult {
  const parts = content.map((part) => {
    if (part.type === 'text') return part.text;
    if (part.type === 'resource' && 'text' in part.resource) return part.resource.text;
    if (part.type === 'resource_link') return `[${part.name}] ${part.uri}`;
    return `[${part.type}: 글로 볼 수 없는 결과]`;
  });
  const text =
    parts.length === 0 && structuredContent ? JSON.stringify(structuredContent) : parts.join('\n');
  return {
    text:
      text.length > MAX_LENGTH
        ? `${text.slice(0, MAX_LENGTH)}\n(결과가 길어 뒤를 잘랐습니다. 범위를 좁혀 다시 찾으세요.)`
        : text || '(결과 없음)',
    isError,
  };
}
