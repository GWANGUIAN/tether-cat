import type { OutboxMessage } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { RoomStatus, RoomSummary, Snapshot } from '@tethercat/protocol';
import { toPlainText } from '../plain-text.js';

export interface RoomEntry {
  id: string;
  title: string;
  preview?: string;
  updatedAt: number;
  folder?: string;
  activity?: { state: 'working' | 'waiting' | 'checking'; label: string };
  unread: number;
  pinned: boolean;
  /** PC에 있는 방입니다. 아직 보내지 못한 새 채팅에는 없습니다. */
  summary?: RoomSummary;
}

export interface RoomListSource {
  snapshot: Pick<Snapshot, 'rooms' | 'workspaces'>;
  /** 저장된 상태가 지금 PC와 같습니다. */
  synced: boolean;
  unread: Readonly<Record<string, number>>;
  outbox: readonly OutboxMessage[];
}

/** 방 목록입니다. 진행 중인 방, 나머지, 보관한 방을 나누고 각각 고정, 최근 순서로 놓습니다. */
export function buildRoomList({ snapshot, synced, unread, outbox }: RoomListSource): {
  active: RoomEntry[];
  recent: RoomEntry[];
  archived: RoomEntry[];
} {
  const folders = new Map(snapshot.workspaces.map(({ id, name }) => [id, name]));
  const known = new Set(snapshot.rooms.map(({ id }) => id));
  const newest = new Map(outbox.map((message) => [message.roomId, message]));

  const entryOf = (summary: RoomSummary): RoomEntry => {
    const { id, title, status, updatedAt, pinned, workspaceId, lastMessage } = summary;
    const local = newest.get(id);
    const isLocalNewer = local && local.createdAt > (lastMessage?.ts ?? 0);
    const preview = isLocalNewer
      ? localPreview(local)
      : lastMessage &&
        `${lastMessage.from === 'user' ? tr('나: ', 'Me: ') : ''}${toPlainText(lastMessage.text)}`;
    const folder = workspaceId === undefined ? undefined : folders.get(workspaceId);
    const activity = activityOf(status, synced);
    return {
      id,
      title,
      updatedAt: Math.max(updatedAt, isLocalNewer ? local.createdAt : 0),
      unread: unread[id] ?? 0,
      pinned,
      summary,
      ...(preview !== undefined && { preview }),
      ...(folder !== undefined && { folder }),
      ...(activity && { activity }),
    };
  };
  /** 첫 메시지를 아직 보내지 못한 새 채팅입니다. */
  const locals = [...newest.values()]
    .filter(({ roomId, newRoom }) => newRoom && !known.has(roomId))
    .map((message): RoomEntry => {
      const folder = folders.get(message.newRoom?.workspaceId ?? '');
      return {
        id: message.roomId,
        title: tr('새 채팅', 'New chat'),
        preview: localPreview(message),
        updatedAt: message.createdAt,
        unread: 0,
        pinned: false,
        ...(folder !== undefined && { folder }),
      };
    });
  const entries = [...snapshot.rooms.map(entryOf), ...locals].toSorted(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt,
  );
  const isArchived = ({ summary }: RoomEntry) => summary?.archived === true;
  const listed = entries.filter((entry) => !isArchived(entry));
  return {
    active: listed.filter(({ activity }) => activity),
    recent: listed.filter(({ activity }) => !activity),
    archived: entries.filter(isArchived),
  };
}

function localPreview({ status, attachments = [], ...message }: OutboxMessage): string {
  const text = message.text || attachments.map(({ name }) => name).join(', ');
  if (status === 'failed') return tr(`보내지 못함: ${text}`, `Not sent: ${text}`);
  return status === 'queued' || status === 'expired'
    ? tr(`보내기 전: ${text}`, `Waiting to send: ${text}`)
    : tr(`나: ${text}`, `Me: ${text}`);
}

function activityOf(status: RoomStatus, synced: boolean): RoomEntry['activity'] {
  if (status !== 'waiting' && status !== 'running' && status !== 'queued') return undefined;
  // 저장된 "작업 중"은 이미 끝났을 수 있습니다.
  if (!synced) return { state: 'checking', label: tr('확인하는 중', 'Checking') };
  if (status === 'waiting')
    return { state: 'waiting', label: tr('확인을 기다려요', 'Needs your answer') };
  return {
    state: 'working',
    label:
      status === 'running' ? tr('작업 중', 'Working') : tr('순서를 기다려요', 'Waiting in line'),
  };
}
