import { describe, expect, it } from 'vitest';
import type { ReceivedRoomEvent } from './events.js';
import { applyRoomEvent, emptyRoomState, reduceRoom } from './room-state.js';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const runId = uuid(900);
const requestId = uuid(901);

type Content = ReceivedRoomEvent extends infer E
  ? E extends ReceivedRoomEvent
    ? Omit<E, 'roomId' | 'seq' | 'id' | 'ts'>
    : never
  : never;

const events = (...contents: Content[]): ReceivedRoomEvent[] =>
  contents.map((content, i) => ({
    ...content,
    roomId: uuid(1),
    seq: i + 1,
    id: uuid(i + 10),
    ts: i,
  }));

const userMessage: Content = {
  type: 'message.user',
  text: '안녕',
  attachments: [],
  clientMessageId: uuid(2),
};
const started: Content = { type: 'run.started', runId, trigger: 'user' };
const finished: Content = {
  type: 'run.finished',
  runId,
  status: 'done',
  durationMs: 1,
  stepCount: 1,
};
const step: Content = { type: 'step.started', runId, stepId: 's', kind: 'web', label: '찾는 중' };
const approval: Content = {
  type: 'approval.requested',
  runId,
  requestId,
  risk: 'send',
  title: '메일 발송',
  preview: { facts: [] },
  expiresAt: 1,
};
const resolved: Content = { type: 'request.resolved', runId, requestId, outcome: 'allowed' };

describe('reduceRoom의 비정상 입력', () => {
  it('모르는 이벤트와 카드가 섞여도 계속 계산한다', () => {
    const state = reduceRoom(
      events(
        userMessage,
        { type: 'unknown', originalType: 'poll', fallbackText: '투표' },
        { type: 'unknown', originalType: 'silent' },
        {
          type: 'card.presented',
          card: { kind: 'unknown', originalKind: 'chart', fallbackText: '그래프' },
        },
        { type: 'message.assistant', markdown: '끝' },
      ),
    );
    expect(state.lastSeq).toBe(5);
    expect(state.items.map((item) => item.kind)).toEqual([
      'user',
      'unknown',
      'unknown',
      'card',
      'assistant',
    ]);
  });

  it('중복되거나 순서가 섞여도 결과가 같다', () => {
    const list = events(userMessage, started, step, approval, resolved, finished);
    const expected = reduceRoom(list);
    expect(reduceRoom([...list, ...list].toReversed())).toEqual(expected);
    expect(reduceRoom(list, reduceRoom(list.slice(0, 3)))).toEqual(expected);
  });

  it('이미 반영한 이벤트는 상태를 바꾸지 않는다', () => {
    const list = events(userMessage, started);
    const state = reduceRoom(list);
    expect(list.reduce(applyRoomEvent, state)).toBe(state);
  });

  it('시작을 모르는 실행, 단계, 요청이 끝나도 멈추지 않는다', () => {
    const state = reduceRoom(
      events(resolved, { type: 'step.finished', runId, stepId: 'x', status: 'done' }, finished),
    );
    expect(state.status).toBe('done');
    expect(state.runs[runId]).toMatchObject({ status: 'done', steps: [] });
    expect(state.items).toHaveLength(1);
  });

  it('실행이 중간에 끝나면 남은 단계와 요청을 닫는다', () => {
    const state = reduceRoom(
      events(started, step, approval, { ...finished, status: 'interrupted' }),
    );
    expect(state.status).toBe('interrupted');
    expect(state.runs[runId]?.steps[0]?.status).toBe('interrupted');
    expect(state.items.at(-1)).toMatchObject({ kind: 'request', outcome: 'cancelled' });
  });

  it('입력을 바꾸지 않는다', () => {
    const list = Object.freeze(events(userMessage, started, finished).toReversed());
    reduceRoom(list);
    expect(emptyRoomState).toEqual({ lastSeq: 0, status: 'idle', items: [], runs: {} });
  });
});

describe('방 상태', () => {
  it('요청, 실행, 승인, 완료 순서로 바뀐다', () => {
    const list = events(userMessage, started, approval, resolved, finished);
    const statuses = list.map((_, i) => reduceRoom(list.slice(0, i + 1)).status);
    expect(statuses).toEqual(['queued', 'running', 'waiting', 'running', 'done']);
  });

  it('실행 중에 보낸 메시지는 상태를 바꾸지 않는다', () => {
    expect(reduceRoom(events(started, userMessage)).status).toBe('running');
  });
});
