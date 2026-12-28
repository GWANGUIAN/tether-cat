import type { ClientState, RoomView } from '@tethercat/client';
import type { RoomState, RoomStatus, RoomSummary } from '@tethercat/protocol';
import type { MascotState } from '@tethercat/ui';
import type { ConnectionSummary } from '../connection/index.js';
import { isRunShown } from './rows.js';

const statuses: Record<RoomStatus, { state: MascotState; text: string }> = {
  idle: { state: 'idle', text: '대기 중' },
  queued: { state: 'thinking', text: '순서를 기다리는 중' },
  running: { state: 'working', text: '작업 중' },
  waiting: { state: 'waiting', text: '확인을 기다리는 중' },
  done: { state: 'done', text: '작업을 마쳤어요' },
  failed: { state: 'error', text: '작업하지 못했어요' },
  interrupted: { state: 'idle', text: '작업을 중단했어요' },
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

/** 채팅 머리글에 보일 상태입니다. */
export function headerStatus(
  status: RoomStatus,
  connection: ConnectionSummary,
): { state: MascotState; text: string } {
  if (connection.status === 'online') return statuses[status];
  if (connection.isNoticeable) return { state: 'offline', text: connection.text };
  // 저장된 "작업 중"은 이미 끝났을 수 있어 확인하기 전에는 그대로 보이지 않습니다.
  return isActiveStatus(status) ? { state: 'idle', text: '확인하는 중' } : statuses[status];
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
}: {
  status: RoomStatus;
  /** 보내는 중인 메시지가 있습니다. */
  isSending: boolean;
  view: Pick<RoomView, 'room' | 'streaming'>;
  synced: ClientState['synced'];
  /** PC가 새 작업을 받지 않습니다. */
  isPaused: boolean;
}): string | undefined {
  if (!synced || streaming.length > 0) return undefined;
  if (status === 'queued') {
    return isPaused
      ? 'PC에서 새 작업 받지 않기를 켰어요. 끄면 바로 시작해요'
      : '앞선 작업이 끝나기를 기다리고 있어요';
  }
  // 답할 수 있는 카드가 대화에 있습니다.
  if (status === 'waiting') return undefined;
  if (status === 'running') {
    const run = Object.values(room.runs).findLast((candidate) => candidate.status === 'running');
    // 진행 카드가 지금 하는 일을 보여 줍니다.
    return run && isRunShown(run) ? undefined : '생각하고 있어요';
  }
  return isSending ? 'PC에 전하고 있어요' : undefined;
}
