import type { OutboxMessage } from '@tethercat/client';
import type { RoomSummary } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { buildRoomList } from './room-list.js';

const room = (id: string, changes: Partial<RoomSummary> = {}): RoomSummary => ({
  id,
  title: id,
  status: 'idle',
  lastSeq: 1,
  updatedAt: 1,
  pinned: false,
  archived: false,
  permissionMode: 'ask',
  connectorIds: [],
  ...changes,
});

const list = (rooms: RoomSummary[], synced = true, outbox: OutboxMessage[] = []) =>
  buildRoomList({ snapshot: { rooms, workspaces: [] }, synced, unread: {}, outbox });

it('진행 중인 방을 나누고 고정한 방, 최근 방의 순서로 놓으며 보관한 방은 따로 모읍니다', () => {
  const { active, recent, archived } = list([
    room('오래된 방'),
    room('고정', { pinned: true }),
    room('최근', { updatedAt: 5 }),
    room('작업', { status: 'running' }),
    room('승인', { status: 'waiting', updatedAt: 3 }),
    room('보관', { archived: true, pinned: true }),
  ]);
  expect(active.map(({ id, activity }) => [id, activity?.state])).toEqual([
    ['승인', 'waiting'],
    ['작업', 'working'],
  ]);
  expect(recent.map(({ id }) => id)).toEqual(['고정', '최근', '오래된 방']);
  expect(archived.map(({ id }) => id)).toEqual(['보관']);
});

it('PC와 맞추기 전에는 저장된 "작업 중"을 확인하는 중으로 보입니다', () => {
  expect(list([room('a', { status: 'running' })], false).active[0]?.activity).toEqual({
    state: 'checking',
    label: '확인하는 중',
  });
});

it('미리보기에서 마크다운 기호를 빼고, 보내지 못한 글이 더 나중이면 그것을 보입니다', () => {
  const lastMessage = {
    from: 'assistant',
    text: '**결정** 사항\n- [문서](https://a.com)',
    ts: 2,
  } as const;
  const rooms = [room('a', { lastMessage })];
  expect(list(rooms).recent[0]?.preview).toBe('결정 사항 문서');
  const message = { id: 'm', roomId: 'a', text: '추가', delivery: 'next', createdAt: 3 } as const;
  expect(list(rooms, false, [{ ...message, status: 'queued' }]).recent[0]?.preview).toBe(
    '보내기 전: 추가',
  );
});
