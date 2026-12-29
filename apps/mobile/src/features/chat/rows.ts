import type { OutboxMessage, RoomView, StreamingAnswer } from '@tethercat/client';
import type { FileRef, ReceivedCard, RunState, TimelineItem } from '@tethercat/protocol';

type UserItem = Extract<TimelineItem, { kind: 'user' }>;

/** 내 메시지가 어디까지 갔는지입니다. */
export type SendStatus =
  | OutboxMessage['status']
  /** PC가 받았고 곧 실행합니다. */
  | 'pending'
  /** 작업 중에 보낸 지시입니다. 하던 단계가 끝나면 반영됩니다. */
  | 'next'
  /** 실행이 끝났는데 읽지 못했습니다. 다음 메시지와 함께 전달됩니다. */
  | 'held'
  | 'received'
  | 'cancelled';

interface RowBase {
  /** 상태가 바뀌어도 그대로라서 같은 요소를 이어서 씁니다. */
  key: string;
  /** 저장된 항목의 순번입니다. 읽던 위치를 기억할 때 씁니다. */
  seq?: number;
}

/** 화면에 위에서 아래로 놓는 한 줄입니다. */
export type Row = RowBase &
  (
    | { kind: 'day'; ts: number }
    | { kind: 'unread' }
    | {
        kind: 'user';
        text: string;
        attachments: readonly FileRef[];
        ts: number;
        status: SendStatus;
        /** 보내지 못했거나 보내기 전인 메시지입니다. */
        message?: OutboxMessage;
        /** PC에 저장된 메시지의 ID입니다. */
        messageId?: string;
        isFirst: boolean;
        isLast: boolean;
      }
    | {
        kind: 'answer';
        text: string;
        /** 쓰는 중이면 없습니다. */
        ts?: number;
        /** 이 답변까지의 대화로 새 채팅을 만들 수 있습니다. */
        canFork: boolean;
        isFirst: boolean;
        isLast: boolean;
      }
    | { kind: 'run'; run: RunState; canRetry: boolean; isWaiting: boolean }
    | { kind: 'card'; card: ReceivedCard; isLatest: boolean }
    | {
        kind: 'request';
        item: Extract<TimelineItem, { kind: 'request' }>;
        /** 여러 요청이 기다리면 가장 먼저 온 것부터 답합니다. */
        isNext: boolean;
      }
    | { kind: 'changes'; item: Extract<TimelineItem, { kind: 'files' }> }
    | { kind: 'other'; item: Extract<TimelineItem, { kind: 'image' | 'unknown' }> }
  );

export interface RowSource {
  view: Pick<RoomView, 'room' | 'hasOlder' | 'streaming'>;
  /** 이 방의 미전송함입니다. */
  outbox: readonly OutboxMessage[];
  /** 방이 지금 실행 중이거나 순서를 기다립니다. */
  isActive: boolean;
  /** 이 순번 뒤의 첫 답변 앞에 안 읽은 곳 표시를 놓습니다. */
  unreadAfter?: number | undefined;
}

/** 다시 그리지 않도록 항상 같은 값을 씁니다. */
const noFiles: readonly FileRef[] = [];

export function buildRows({ view, outbox, isActive, unreadAfter }: RowSource): Row[] {
  const { room, hasOlder, streaming } = view;
  const rows: Row[] = [];
  /** 에이전트가 아직 읽지 않은 지시는 지금 쓰는 답변보다 뒤에 놓습니다. */
  const unreadInputs: UserItem[] = [];
  const lastRunId = room.items.findLast(({ kind }) => kind === 'run')?.runId;
  const nextRequest = findPendingRequest(room.items);
  const runEnds = findRunEnds(room.items);
  /** 선택지는 글보다 먼저 와도 답변이 끝난 뒤 맨 아래에 놓습니다. */
  const choices = new Map<string, Row[]>();
  let isUnreadShown = false;
  /** 이 순번보다 앞의 선택지는 이미 지나갔습니다. */
  const lastUserSeq =
    outbox.length > 0 ? Infinity : (room.items.findLast(({ kind }) => kind === 'user')?.seq ?? 0);

  for (const [index, item] of room.items.entries()) {
    if (!isUnreadShown && unreadAfter !== undefined && isAnswer(item) && item.seq > unreadAfter) {
      rows.push({ kind: 'unread', key: 'unread' });
      isUnreadShown = true;
    }
    if (item.kind === 'user' && item.delivery === 'pending') unreadInputs.push(item);
    else if (item.kind === 'user') rows.push(userRow(item, item.delivery));
    else if (item.kind === 'assistant') {
      rows.push({
        kind: 'answer',
        key: item.id,
        seq: item.seq,
        text: item.markdown,
        ts: item.ts,
        canFork: item.canFork,
        isFirst: true,
        isLast: true,
      });
    } else if (item.kind === 'card') {
      const { id: key, seq, card, runId } = item;
      const isLatest = seq > lastUserSeq;
      if (card.kind === 'choices' && runId !== undefined) {
        const row: Row = { kind: 'card', key, card, isLatest };
        choices.set(runId, [...(choices.get(runId) ?? []), row]);
      } else rows.push({ kind: 'card', key, seq, card, isLatest });
    } else if (item.kind === 'request') {
      rows.push({
        kind: 'request',
        key: item.id,
        seq: item.seq,
        item,
        isNext: item === nextRequest,
      });
    } else if (item.kind === 'files') {
      rows.push({ kind: 'changes', key: item.id, seq: item.seq, item });
    } else if (item.kind !== 'run') rows.push({ kind: 'other', key: item.id, seq: item.seq, item });

    for (const runId of runEnds.get(index) ?? []) {
      const run = room.runs[runId];
      if (run?.status !== 'running') rows.push(...(choices.get(runId) ?? []));
      if (run && run.status !== 'running' && isRunShown(run)) {
        rows.push({
          kind: 'run',
          key: `run:${runId}`,
          run,
          canRetry: runId === lastRunId,
          isWaiting: false,
        });
      }
    }
  }

  for (const answer of streaming) rows.push(streamingRow(answer));
  const current = lastRunId === undefined ? undefined : room.runs[lastRunId];
  if (current?.status === 'running' && isRunShown(current)) {
    const isWaiting = nextRequest !== undefined;
    rows.push({ kind: 'run', key: `run:${current.id}`, run: current, canRetry: false, isWaiting });
  }
  for (const item of unreadInputs) {
    rows.push(userRow(item, unreadStatus(item, current, isActive)));
  }
  const arrived = new Set(
    room.items.flatMap((item) => (item.kind === 'user' ? [item.clientMessageId] : [])),
  );
  for (const message of outbox) {
    if (arrived.has(message.id)) continue;
    const { id: key, text, attachments = noFiles, createdAt: ts, status } = message;
    rows.push({
      kind: 'user',
      key,
      text,
      attachments,
      ts,
      status,
      message,
      isFirst: true,
      isLast: true,
    });
  }
  return addDays(group(rows), hasOlder);
}

function unreadStatus({ ts }: UserItem, run: RunState | undefined, isActive: boolean): SendStatus {
  if (!run) return 'pending';
  if (run.status === 'running') return ts < run.startedAt ? 'pending' : 'next';
  // 끝난 실행 뒤에 보낸 메시지는 곧 새 실행이 읽습니다.
  return !isActive && ts <= run.startedAt + (run.durationMs ?? 0) ? 'held' : 'pending';
}

/** 바뀌지 않은 줄은 다시 그리지 않게 합니다. 안의 값은 바뀔 때만 새 객체입니다. */
export function isSameRow(a: Row, b: Row): boolean {
  const [entries, other] = [Object.entries(a), new Map(Object.entries(b))];
  return (
    entries.length === other.size &&
    entries.every(([name, value]) => Object.is(value, other.get(name)))
  );
}

const userRow = (item: UserItem, status: SendStatus): Row => ({
  kind: 'user',
  key: item.clientMessageId,
  seq: item.seq,
  text: item.text,
  attachments: item.attachments,
  ts: item.ts,
  status,
  messageId: item.id,
  isFirst: true,
  isLast: true,
});

const streamingRow = ({ id, text }: StreamingAnswer): Row => ({
  kind: 'answer',
  key: id,
  text,
  canFork: false,
  isFirst: true,
  isLast: true,
});

/** 답을 기다리는 요청 중 가장 먼저 온 것입니다. */
export const findPendingRequest = (items: readonly TimelineItem[]) =>
  items.find((item) => item.kind === 'request' && item.outcome === undefined);

/** 글 없이 카드로만 답하기도 합니다. */
export const isAnswer = ({ kind }: TimelineItem): boolean =>
  kind === 'assistant' || kind === 'card';

/** 답변만 하고 끝난 작업에는 과정을 보이지 않습니다. 예약한 작업은 그렇다고 표시합니다. */
export const isRunShown = (run: RunState): boolean =>
  countSteps(run) > 0 ||
  run.status === 'failed' ||
  run.status === 'interrupted' ||
  (run.status === 'running' ? run.plan.length > 0 : run.trigger === 'schedule');

/** 기록을 중간부터 받아도 끝난 작업의 전체 단계 수는 압니다. */
export const countSteps = ({ steps, stepCount = 0 }: RunState): number =>
  Math.max(steps.length, stepCount);

/** 작업의 결과는 그 작업에서 나온 마지막 항목 아래에 놓습니다. */
function findRunEnds(items: readonly TimelineItem[]): Map<number, string[]> {
  const last = new Map<string, number>();
  for (const [index, { runId }] of items.entries()) {
    if (runId !== undefined) last.set(runId, index);
  }
  const ends = new Map<number, string[]>();
  for (const [runId, index] of last) ends.set(index, [...(ends.get(index) ?? []), runId]);
  return ends;
}

/** 이보다 오래 쉬었다가 쓴 글은 따로 묶습니다. */
const GROUP_GAP_MS = 5 * 60_000;

/** 같은 사람이 이어서 쓴 글을 묶습니다. 상태를 알려야 하는 메시지는 묶음 중간에도 따로 끝냅니다. */
function group(rows: readonly Row[]): Row[] {
  const isJoined = (a: Row | undefined, b: Row | undefined) => {
    if (a?.kind === 'answer' && b?.kind === 'answer') return isNear(a.ts, b.ts);
    return a?.kind === 'user' && b?.kind === 'user' && a.status === b.status && isNear(a.ts, b.ts);
  };
  return rows.map((row, index) => {
    if (row.kind !== 'user' && row.kind !== 'answer') return row;
    const isFirst = !isJoined(rows[index - 1], row);
    const needsStatus =
      row.kind === 'user' &&
      ['failed', 'expired', 'held', 'queued', 'uploading'].includes(row.status);
    return { ...row, isFirst, isLast: needsStatus || !isJoined(row, rows[index + 1]) };
  });
}

const isNear = (a: number | undefined, b: number | undefined) =>
  a === undefined || b === undefined || (Math.abs(b - a) < GROUP_GAP_MS && isSameDay(a, b));

const isSameDay = (a: number, b: number) =>
  new Date(a).toDateString() === new Date(b).toDateString();

/** 날짜가 바뀌는 곳에 표시를 놓습니다. */
function addDays(rows: readonly Row[], hasOlder: boolean): Row[] {
  let last: number | undefined;
  return rows.flatMap((row): Row[] => {
    const ts = row.kind === 'user' || row.kind === 'answer' ? row.ts : undefined;
    if (ts === undefined) return [row];
    const isNewDay = last === undefined ? !hasOlder : !isSameDay(last, ts) && ts > last;
    last = Math.max(last ?? ts, ts);
    // 더 이전 대화가 있으면 첫 글이 그날의 처음인지 아직 모릅니다.
    if (!isNewDay) return [row];
    return [{ kind: 'day', key: `day:${new Date(ts).toDateString()}`, ts }, row];
  });
}
