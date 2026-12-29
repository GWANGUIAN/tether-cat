import type { SyncClient } from '@tethercat/client';
import { useSyncExternalStore } from 'react';
import { buildRoomList } from './room-list.js';

/** 저장된 목록이 아직 없으면 `snapshot`이 없습니다. */
export function useRoomList(client: SyncClient) {
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const unread = useSyncExternalStore(client.reads.subscribe, client.reads.getUnread);
  const outbox = useSyncExternalStore(client.outbox.subscribe, client.outbox.getMessages);
  const source = { snapshot: snapshot ?? { rooms: [], workspaces: [] }, synced, unread, outbox };
  return { snapshot, ...buildRoomList(source) };
}
