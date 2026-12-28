import type { SavedConnector } from '@tethercat/core';
import type { ConnectorSummary } from '@tethercat/protocol';
import type { Entry, EntryMethod } from './entry.js';

export interface ConnectorState {
  saved: SavedConnector | undefined;
  isConnecting: boolean;
  problem: string | undefined;
  isReady: (method: EntryMethod) => boolean;
}

const methodText: Record<EntryMethod['kind'], { name: string; description: string }> = {
  'claude-ai': {
    name: 'claude.ai 커넥터로 연결',
    description: 'claude.ai에 연결해 둔 것을 그대로 씁니다.',
  },
  'remote-mcp': { name: '직접 로그인해서 연결', description: 'PC의 브라우저에서 로그인합니다.' },
  builtin: { name: '직접 로그인해서 연결', description: 'PC의 브라우저에서 로그인합니다.' },
  local: { name: '연결', description: 'PC에서 허용한 명령을 실행합니다.' },
};

/** 화면에 보일 정보입니다. 토큰, 주소, 실행 명령은 넣지 않습니다. */
export function summarize(
  { id, name, category, description, recommended, methods, abilities, help, ...entry }: Entry,
  { saved, isConnecting, problem, isReady }: ConnectorState,
): ConnectorSummary {
  const permissions = [
    { title: '바로 해요', items: [...abilities.read] },
    { title: '승인을 받고 해요', items: [...abilities.ask] },
  ].filter(({ items }) => items.length > 0);
  return {
    id,
    name,
    status: !saved ? 'disconnected' : saved.needsLogin ? 'auth_required' : 'connected',
    description,
    category,
    ...(recommended && { recommended }),
    // 사용자가 추가한 연동은 확인하는 대상이 아닙니다.
    ...(entry.source && entry.verifiedAt === undefined && { unverified: true }),
    ...(saved?.account !== undefined && { account: saved.account }),
    ...(isConnecting && { connecting: true }),
    ...(problem !== undefined && { problem }),
    permissions,
    methods: methods.map((method) => ({
      id: method.kind,
      ...methodText[method.kind],
      ready: isReady(method),
      active: saved?.method === method.kind,
    })),
    help: [...help],
  };
}
