import type { OutboxMessage } from '@tethercat/client';
import { type ReceivedRoomEvent, reduceRoom } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { buildRows, type Row, type RowSource } from './rows.js';

const HOUR = 3600_000;
const noon = new Date(2026, 0, 10, 12).getTime();

type Input = ReceivedRoomEvent extends infer E
  ? E extends ReceivedRoomEvent
    ? Omit<E, 'roomId' | 'seq' | 'ts' | 'id'> & { id?: string; ts?: number }
    : never
  : never;

interface Options extends Partial<Omit<RowSource, 'view'>> {
  hasOlder?: boolean;
  streaming?: RowSource['view']['streaming'];
}

function rowsOf(inputs: Input[], options: Options = {}): Row[] {
  const events = inputs.map((input, index): ReceivedRoomEvent => ({
    ts: noon + index,
    id: `e${index + 1}`,
    ...input,
    roomId: 'room',
    seq: index + 1,
  }));
  const { hasOlder = false, streaming = [], ...source } = options;
  return buildRows({
    view: { room: reduceRoom(events), hasOlder, streaming },
    outbox: [],
    isActive: false,
    ...source,
  });
}

const user = (id: string, ts?: number): Input => ({
  type: 'message.user',
  id,
  text: id,
  attachments: [],
  clientMessageId: `c-${id}`,
  ...(ts !== undefined && { ts }),
});
const answer = (id: string, ts?: number): Input => ({
  type: 'message.assistant',
  id,
  markdown: id,
  ...(ts !== undefined && { ts }),
});
const started: Input = { type: 'run.started', runId: 'run', trigger: 'user' };
const finished = (status: 'done' | 'interrupted', stepCount = 0): Input => ({
  type: 'run.finished',
  runId: 'run',
  status,
  durationMs: HOUR,
  stepCount,
});
const choices: Input = {
  type: 'card.presented',
  id: 'card',
  card: {
    kind: 'choices',
    prompt: '다음은?',
    options: [{ label: '예약', message: '예약해 줘' }],
    fallbackText: '다음은?',
  },
};
const isLatest = (rows: readonly Row[]) =>
  rows.flatMap((row) => (row.kind === 'card' ? [row.isLatest] : []));
const received = (messageId: string): Input => ({ type: 'message.received', messageId });
const step: Input = {
  type: 'step.started',
  runId: 'run',
  stepId: 's',
  kind: 'file',
  label: '파일 읽기',
};

const keys = (rows: readonly Row[]) => rows.filter(({ kind }) => kind !== 'day').map((r) => r.key);
const statuses = (rows: readonly Row[]) =>
  rows.flatMap((row) => (row.kind === 'user' ? [row.status] : []));

const rowsOfRun = (withStep: boolean) =>
  rowsOf([
    user('a'),
    started,
    received('a'),
    ...(withStep ? [step] : []),
    { ...answer('b'), runId: 'run' },
    finished('done', withStep ? 1 : 0),
    user('c', noon + 2 * HOUR),
  ]);

describe('buildRows', () => {
  it('쓰는 답변, 진행 카드, 읽지 않은 지시, 미전송 메시지의 순서로 끝에 놓습니다', () => {
    const queued: OutboxMessage = {
      id: 'c-c',
      roomId: 'room',
      text: 'c',
      delivery: 'next',
      createdAt: noon,
      status: 'queued',
    };
    const rows = rowsOf([user('a'), started, received('a'), step, user('b')], {
      streaming: [{ id: 'answer', runId: 'run', text: '쓰는 중' }],
      // 이미 도착한 메시지는 두 번 보이지 않습니다.
      outbox: [{ ...queued, id: 'c-b' }, queued],
      isActive: true,
    });
    expect(keys(rows)).toEqual(['c-a', 'answer', 'run:run', 'c-b', 'c-c']);
    expect(statuses(rows)).toEqual(['received', 'next', 'queued']);
  });

  it('읽지 못하고 끝난 지시와 막 보낸 메시지를 구분합니다', () => {
    const interrupted = [user('a'), started, received('a'), user('b'), finished('interrupted')];
    expect(statuses(rowsOf(interrupted))).toEqual(['received', 'held']);
    expect(statuses(rowsOf([...interrupted, user('c', noon + 2 * HOUR)]))).toEqual([
      'received',
      'held',
      'pending',
    ]);
    expect(statuses(rowsOf([user('a')]))).toEqual(['pending']);
  });

  it('단계 없이 끝난 작업의 카드는 숨기고, 단계가 있으면 마지막 답변 아래에 놓습니다', () => {
    expect(keys(rowsOfRun(false))).toEqual(['c-a', 'b', 'c-c']);
    expect(keys(rowsOfRun(true))).toEqual(['c-a', 'b', 'run:run', 'c-c']);
  });

  it('이어서 쓴 글을 묶고 날짜가 바뀐 곳을 표시합니다', () => {
    const inputs = [
      answer('a'),
      answer('b', noon + 1000),
      answer('c', noon + HOUR),
      answer('d', noon + 24 * HOUR),
    ];
    const rows = rowsOf(inputs);
    expect(rows.map((row) => row.kind)).toEqual([
      'day',
      'answer',
      'answer',
      'answer',
      'day',
      'answer',
    ]);
    expect(
      rows.flatMap((row) => (row.kind === 'answer' ? [[row.isFirst, row.isLast]] : [])),
    ).toEqual([
      [true, false],
      [false, true],
      [true, true],
      [true, true],
    ]);
    // 더 이전 대화가 있으면 첫 글이 그날의 처음인지 모릅니다.
    expect(rowsOf(inputs, { hasOlder: true })[0]?.kind).toBe('answer');
  });

  it('안 읽은 곳은 첫 안 읽은 답변 앞에 한 번만 표시합니다', () => {
    const rows = rowsOf([answer('a'), user('b'), answer('c'), answer('d')], { unreadAfter: 1 });
    expect(keys(rows)).toEqual(['a', 'unread', 'c', 'd', 'c-b']);
  });

  it('선택지는 뒤에 보낸 메시지가 없을 때만 누를 수 있습니다', () => {
    expect(isLatest(rowsOf([user('a'), choices, answer('b')]))).toEqual([true]);
    expect(isLatest(rowsOf([user('a'), choices, user('c')]))).toEqual([false]);
    const outbox: OutboxMessage[] = [
      { id: 'x', roomId: 'room', text: 'x', delivery: 'next', createdAt: noon, status: 'queued' },
    ];
    expect(isLatest(rowsOf([user('a'), choices], { outbox }))).toEqual([false]);
  });

  it('선택지는 글보다 먼저 와도 답변이 끝난 뒤 맨 아래에 놓습니다', () => {
    const items: Input[] = [
      user('a'),
      started,
      received('a'),
      { ...choices, runId: 'run' },
      { ...answer('b'), runId: 'run' },
    ];
    expect(keys(rowsOf(items))).toEqual(['c-a', 'b']);
    expect(keys(rowsOf([...items, finished('done')]))).toEqual(['c-a', 'b', 'card']);
  });
});
