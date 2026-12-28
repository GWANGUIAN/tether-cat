import type { OutboxMessage } from '@tethercat/client';
import type { RoomStatus, RoomSummary, Snapshot } from '@tethercat/protocol';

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

/** 방 목록입니다. 진행 중인 방과 나머지를 나누고 각각 고정, 최근 순서로 놓습니다. */
export function buildRoomList({ snapshot, synced, unread, outbox }: RoomListSource): {
  active: RoomEntry[];
  recent: RoomEntry[];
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
      : lastMessage && `${lastMessage.from === 'user' ? '나: ' : ''}${toPlain(lastMessage.text)}`;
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
        title: '새 채팅',
        preview: localPreview(message),
        updatedAt: message.createdAt,
        unread: 0,
        pinned: false,
        ...(folder !== undefined && { folder }),
      };
    });
  const entries = [
    ...snapshot.rooms.filter(({ archived }) => !archived).map(entryOf),
    ...locals,
  ].toSorted((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  return {
    active: entries.filter(({ activity }) => activity),
    recent: entries.filter(({ activity }) => !activity),
  };
}

function localPreview({ status, text }: OutboxMessage): string {
  if (status === 'failed') return `보내지 못함: ${text}`;
  return status === 'queued' || status === 'expired' ? `보내기 전: ${text}` : `나: ${text}`;
}

function activityOf(status: RoomStatus, synced: boolean): RoomEntry['activity'] {
  if (status !== 'waiting' && status !== 'running' && status !== 'queued') return undefined;
  // 저장된 "작업 중"은 이미 끝났을 수 있습니다.
  if (!synced) return { state: 'checking', label: '확인하는 중' };
  if (status === 'waiting') return { state: 'waiting', label: '확인을 기다려요' };
  return { state: 'working', label: status === 'running' ? '작업 중' : '순서를 기다려요' };
}

/** 두 줄 미리보기에 마크다운 기호가 보이지 않게 합니다. */
const toPlain = (markdown: string): string =>
  markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)?/g, '$1')
    .replace(/\*\*|`+|~~|\|/g, '')
    .replace(/^\s*(#{1,6}|>|[-*+])\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
