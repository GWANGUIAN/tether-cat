import type { FileRef, ReceivedCard } from './cards.js';
import type { AppError } from './errors.js';
import type {
  FileChange,
  PendingRequest,
  PlanItem,
  QuestionAnswers,
  ReceivedRoomEvent,
  RequestOutcome,
  RunStatus,
  StepKind,
} from './events.js';
import type { RoomStatus } from './messages.js';

export interface StepState {
  id: string;
  /** 시작한 이벤트의 순번입니다. 작업 중에 쓴 글과 앞뒤를 맞출 때 씁니다. */
  seq: number;
  parentId?: string;
  kind: StepKind;
  label: string;
  status: 'running' | 'done' | 'failed' | 'interrupted';
  detail?: string;
}

export interface RunState {
  id: string;
  status: 'running' | RunStatus;
  startedAt: number;
  /** 없으면 기록을 중간부터 받아 시작을 모릅니다. `startedAt`과 `steps`가 전체가 아닙니다. */
  trigger?: 'user' | 'schedule';
  durationMs?: number;
  /** 끝난 실행의 전체 단계 수입니다. */
  stepCount?: number;
  error?: AppError;
  steps: StepState[];
  plan: PlanItem[];
}

interface ItemBase {
  id: string;
  seq: number;
  ts: number;
  runId?: string;
}

/** 대화 화면에 순서대로 그릴 항목입니다. */
export type TimelineItem = ItemBase &
  (
    | {
        kind: 'user';
        text: string;
        attachments: FileRef[];
        clientMessageId: string;
        /** `pending`은 PC가 받았지만 에이전트가 아직 읽지 않은 지시입니다. */
        delivery: 'pending' | 'received' | 'cancelled';
      }
    | {
        kind: 'assistant';
        markdown: string;
        /** 이 답변부터 대화를 나눌 수 있습니다. */
        canFork: boolean;
      }
    | { kind: 'run'; runId: string }
    | { kind: 'card'; card: ReceivedCard }
    | {
        kind: 'request';
        request: PendingRequest;
        outcome?: RequestOutcome;
        answers?: QuestionAnswers;
        note?: string;
        allowedEdits?: boolean;
        allowedSite?: boolean;
        allowedSimilar?: boolean;
      }
    | {
        kind: 'files';
        runId: string;
        files: FileChange[];
        /** 되돌린 파일의 위치입니다. */
        undone: string[];
      }
    | { kind: 'image'; blobId: string; alt: string }
    | { kind: 'unknown'; fallbackText?: string }
  );

export interface RoomState {
  lastSeq: number;
  status: RoomStatus;
  title?: string;
  titleSource?: 'auto' | 'user';
  items: TimelineItem[];
  runs: Record<string, RunState>;
}

export const emptyRoomState: RoomState = { lastSeq: 0, status: 'idle', items: [], runs: {} };

/** 이벤트로 방의 상태를 계산합니다. 순서가 섞이거나 중복된 이벤트가 있어도 결과가 같습니다. */
export function reduceRoom(
  events: readonly ReceivedRoomEvent[],
  initial: RoomState = emptyRoomState,
): RoomState {
  return events.toSorted((a, b) => a.seq - b.seq).reduce(applyRoomEvent, initial);
}

/** 이벤트 하나를 더합니다. 이미 반영한 순번은 무시합니다. */
export function applyRoomEvent(state: RoomState, event: ReceivedRoomEvent): RoomState {
  if (event.seq <= state.lastSeq) return state;
  const next = applyContent({ ...state, lastSeq: event.seq }, event);
  return { ...next, status: statusAfter(state.status, next, event) };
}

function applyContent(state: RoomState, event: ReceivedRoomEvent): RoomState {
  const base: ItemBase = {
    id: event.id,
    seq: event.seq,
    ts: event.ts,
    ...(event.runId !== undefined && { runId: event.runId }),
  };
  const add = (item: TimelineItem): RoomState => ({ ...state, items: [...state.items, item] });

  switch (event.type) {
    case 'message.user':
      return add({
        ...base,
        kind: 'user',
        text: event.text,
        attachments: event.attachments,
        clientMessageId: event.clientMessageId,
        delivery: 'pending',
      });
    case 'message.received':
      return { ...state, items: receiveMessage(state.items, event.messageId) };
    case 'message.cancelled':
      return {
        ...state,
        items: state.items.map((item) =>
          item.kind === 'user' && item.id === event.messageId
            ? { ...item, delivery: 'cancelled' }
            : item,
        ),
      };
    case 'message.assistant':
      return add({
        ...base,
        kind: 'assistant',
        markdown: event.markdown,
        canFork: event.checkpoint !== undefined,
      });
    case 'run.started':
      return updateRun(state, event, (run) => ({ ...run, trigger: event.trigger }));
    case 'run.finished':
      return finishRun(state, event);
    case 'step.started':
      return updateRun(state, event, (run) => ({
        ...run,
        steps: [
          ...run.steps.filter((step) => step.id !== event.stepId),
          {
            id: event.stepId,
            seq: event.seq,
            kind: event.kind,
            label: event.label,
            status: 'running',
            ...(event.parentId !== undefined && { parentId: event.parentId }),
          },
        ],
      }));
    case 'step.finished':
      return updateRun(state, event, (run) => ({
        ...run,
        steps: run.steps.map((step) =>
          step.id === event.stepId
            ? {
                ...step,
                status: event.status,
                ...(event.detail !== undefined && { detail: event.detail }),
              }
            : step,
        ),
      }));
    case 'plan.updated':
      return updateRun(state, event, (run) => ({ ...run, plan: event.items }));
    case 'card.presented':
      return add({ ...base, kind: 'card', card: event.card });
    case 'approval.requested':
    case 'question.requested':
    case 'secret.requested':
      return add({ ...base, kind: 'request', request: event });
    case 'request.resolved':
      return {
        ...state,
        items: state.items.map((item) =>
          item.kind === 'request' && item.request.requestId === event.requestId
            ? {
                ...item,
                outcome: event.outcome,
                ...(event.answers !== undefined && { answers: event.answers }),
                ...(event.note !== undefined && { note: event.note }),
                ...(event.allowedEdits !== undefined && { allowedEdits: event.allowedEdits }),
                ...(event.allowedSite !== undefined && { allowedSite: event.allowedSite }),
                ...(event.allowedSimilar !== undefined && { allowedSimilar: event.allowedSimilar }),
              }
            : item,
        ),
      };
    case 'files.changed':
      return add({
        ...base,
        kind: 'files',
        runId: event.runId,
        files: event.files,
        undone: [],
      });
    case 'files.undone':
      return {
        ...state,
        items: state.items.map((item) =>
          item.kind === 'files' && item.runId === event.runId
            ? { ...item, undone: [...new Set([...item.undone, ...event.paths])] }
            : item,
        ),
      };
    case 'image.captured':
      return add({ ...base, kind: 'image', blobId: event.blobId, alt: event.alt });
    case 'room.renamed':
      return { ...state, title: event.title, titleSource: event.source };
    case 'unknown':
      return add({
        ...base,
        kind: 'unknown',
        ...(event.fallbackText !== undefined && { fallbackText: event.fallbackText }),
      });
  }
}

/**
 * 작업 중에 온 지시는 에이전트가 읽은 자리로 옮깁니다. 보낼 때 쓰고 있던 답변이 지시보다 먼저
 * 시작했으므로, 받은 순서대로 두면 대화의 앞뒤가 바뀝니다.
 */
function receiveMessage(items: TimelineItem[], messageId: string): TimelineItem[] {
  const index = items.findIndex((item) => item.kind === 'user' && item.id === messageId);
  const item = items[index];
  if (item?.kind !== 'user' || item.delivery !== 'pending') return items;
  const received: TimelineItem = { ...item, delivery: 'received' };
  const isAnsweredAfter = items
    .slice(index + 1)
    .some(({ kind }) => kind !== 'user' && kind !== 'run');
  return isAnsweredAfter ? [...items.toSpliced(index, 1), received] : items.with(index, received);
}

/** 기록을 중간부터 받으면 `run.started`가 없을 수 있어, 처음 보는 실행은 새로 만듭니다. */
function updateRun(
  state: RoomState,
  event: ReceivedRoomEvent & { runId: string },
  update: (run: RunState) => RunState,
): RoomState {
  const { runId } = event;
  const existing = state.runs[runId];
  const run = existing ?? {
    id: runId,
    status: 'running',
    startedAt: event.ts,
    steps: [],
    plan: [],
  };
  return {
    ...state,
    runs: { ...state.runs, [runId]: update(run) },
    items: existing
      ? state.items
      : [...state.items, { kind: 'run', id: event.id, seq: event.seq, ts: event.ts, runId }],
  };
}

/** 끝난 실행의 진행 중인 단계와 응답을 기다리던 요청도 함께 닫습니다. */
function finishRun(
  state: RoomState,
  event: Extract<ReceivedRoomEvent, { type: 'run.finished' }>,
): RoomState {
  const next = updateRun(state, event, (run) => ({
    ...run,
    status: event.status,
    durationMs: event.durationMs,
    stepCount: event.stepCount,
    ...(event.error !== undefined && { error: event.error }),
    steps: run.steps.map((step) =>
      step.status === 'running' ? { ...step, status: 'interrupted' } : step,
    ),
  }));
  return {
    ...next,
    items: next.items.map((item) => {
      if (item.kind === 'request' && item.runId === event.runId && item.outcome === undefined) {
        return { ...item, outcome: 'cancelled' };
      }
      // 모든 지시를 읽어야 끝납니다. `message.received`가 없던 예전 기록도 이렇게 닫습니다.
      if (item.kind === 'user' && item.delivery === 'pending' && event.status === 'done') {
        return { ...item, delivery: 'received' };
      }
      return item;
    }),
  };
}

function statusAfter(previous: RoomStatus, state: RoomState, event: ReceivedRoomEvent): RoomStatus {
  if (event.type === 'run.finished') return event.status;
  if (event.type === 'message.user' && previous !== 'running' && previous !== 'waiting') {
    return 'queued';
  }
  if (state.items.some((item) => item.kind === 'request' && item.outcome === undefined)) {
    return 'waiting';
  }
  if (event.type === 'run.started' || previous === 'waiting') return 'running';
  return previous;
}
