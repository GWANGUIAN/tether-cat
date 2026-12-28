import { createAppError } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { summarizeConnection } from './connection-summary.js';

const connecting = {
  connection: { status: 'connecting' },
  synced: false,
  pcOnline: undefined,
} as const;

it('가장 가까운 원인을 알려 줍니다', () => {
  expect(summarizeConnection(connecting, true).status).toBe('connecting');
  expect(summarizeConnection(connecting, false).text).toContain('인터넷');
  expect(summarizeConnection({ ...connecting, pcOnline: false }, true).text).toContain('PC가 꺼져');
});

it('PC가 끊기면 응답 없음을 알아내기 전에도 연결됨으로 보이지 않습니다', () => {
  const online = { connection: { status: 'online' }, synced: true, pcOnline: true } as const;
  expect(summarizeConnection(online, true).status).toBe('online');
  expect(summarizeConnection({ ...online, pcOnline: false }, true).status).toBe('offline');
});

it('저절로 풀리지 않는 문제는 이유를 그대로 보여 줍니다', () => {
  const error = createAppError('VERSION_MISMATCH', '업데이트해 주세요.');
  const state = { ...connecting, connection: { status: 'failed', error } } as const;
  expect(summarizeConnection(state, false)).toEqual({
    status: 'failed',
    text: '업데이트해 주세요.',
  });
});
