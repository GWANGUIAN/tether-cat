import type { ClientState, RoomView } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { RoomState, RoomStatus, RoomSummary } from '@tethercat/protocol';
import type { MascotState } from '@tethercat/ui';
import type { ChatTexts } from '../chat-actions.js';
import { isRunShown } from './rows.js';

/** 방의 상태마다 고양이의 모습과 문구입니다. */
export const roomStatuses: Record<RoomStatus, { state: MascotState; text: string }> = {
  idle: { state: 'idle', text: tr('대기 중', 'Idle') },
  queued: { state: 'thinking', text: tr('순서를 기다리는 중', 'Waiting in line') },
  running: { state: 'working', text: tr('작업 중', 'Working') },
  waiting: { state: 'waiting', text: tr('확인을 기다리는 중', 'Waiting for your answer') },
  done: { state: 'done', text: tr('작업을 마쳤어요', 'Task finished') },
  failed: { state: 'error', text: tr('작업하지 못했어요', 'Task failed') },
  interrupted: { state: 'idle', text: tr('작업을 중단했어요', 'Task stopped') },
};

const activeStatuses: ReadonlySet<RoomStatus> = new Set(['queued', 'running', 'waiting']);

export const isActiveStatus = (status: RoomStatus): boolean => activeStatuses.has(status);

/** 방 목록과 대화는 따로 도착하므로 더 나중까지 반영한 쪽을 믿습니다. */
export function currentStatus(
  room: Pick<RoomState, 'lastSeq' | 'status'>,
  summary: Pick<RoomSummary, 'lastSeq' | 'status'> | undefined,
): RoomStatus {
  return !summary || room.lastSeq > summary.lastSeq ? room.status : summary.status;
}

/**
 * 답변이나 진행 카드가 보이지 않는 동안 무엇을 하고 있는지입니다. 따로 알릴 것이 없으면
 * `undefined`입니다.
 */
export function liveStatusText({
  status,
  isSending,
  view: { room, streaming },
  synced,
  isPaused,
  texts,
}: {
  status: RoomStatus;
  /** 보내는 중인 메시지가 있습니다. */
  isSending: boolean;
  view: Pick<RoomView, 'room' | 'streaming'>;
  synced: ClientState['synced'];
  /** PC가 새 작업을 받지 않습니다. */
  isPaused: boolean;
  texts: Pick<ChatTexts, 'paused' | 'sending'>;
}): string | undefined {
  if (!synced || streaming.length > 0) return undefined;
  if (status === 'queued') {
    return isPaused
      ? texts.paused
      : tr('앞선 작업이 끝나기를 기다리고 있어요', 'Waiting for the previous task to finish');
  }
  // 답할 수 있는 카드가 대화에 있습니다.
  if (status === 'waiting') return undefined;
  if (status === 'running') {
    const run = Object.values(room.runs).findLast((candidate) => candidate.status === 'running');
    // 진행 카드가 지금 하는 일을 보여 줍니다.
    return run && isRunShown(run) ? undefined : tr('생각하고 있어요', 'Thinking');
  }
  return isSending ? texts.sending : undefined;
}
