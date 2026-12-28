import type { CustomConnector } from '@tethercat/core';
import type { CatalogEntry, ConnectionMethod } from './catalog/types.js';

/** 목록의 연동과 사용자가 추가한 연동을 같은 방법으로 다룹니다. */
export interface Entry extends Omit<CatalogEntry, 'methods' | 'source'> {
  /** 사용자가 추가한 연동에는 없습니다. */
  source?: CatalogEntry['source'];
  methods: readonly EntryMethod[];
}

export type EntryMethod = ConnectionMethod | { kind: 'local'; command: string; args: string[] };

/** 무엇을 하는 도구인지 알 수 없으므로 모두 승인을 받습니다. */
export const fromCustom = ({ id, name, target }: CustomConnector): Entry => ({
  id,
  name,
  category: '직접 추가',
  description: target.kind === 'remote' ? new URL(target.url).host : '이 PC에서 실행하는 연동',
  methods: [
    target.kind === 'remote'
      ? { kind: 'remote-mcp', url: target.url }
      : { kind: 'local', command: target.command, args: target.args },
  ],
  abilities: { read: [], ask: ['모든 도구를 쓸 때마다'] },
  tools: {},
  help: [],
});
