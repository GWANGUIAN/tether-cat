import type { SyncClient } from '@tethercat/client';
import { useSyncExternalStore } from 'react';

/** 지금 PC의 내용을 바꿀 수 있습니다. */
export function useSynced(client: SyncClient): boolean {
  const { synced, connection } = useSyncExternalStore(client.subscribe, client.getState);
  return synced && connection.status === 'online';
}
