import type { SyncClient } from '@tethercat/client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { type ConnectionSummary, summarizeConnection } from './connection-summary.js';
import { useOnline } from './use-online.js';

/** 잠깐 끊겼다 이어질 때마다 화면이 깜박이지 않게 기다리는 시간입니다. */
export const NOTICE_AFTER_MS = 1500;

export function useConnection(client: SyncClient): ConnectionSummary {
  const summary = summarizeConnection(
    useSyncExternalStore(client.subscribe, client.getState),
    useOnline(),
  );
  const [isLate, setIsLate] = useState(false);
  const isOnline = summary.status === 'online';
  useEffect(() => {
    if (isOnline) return undefined;
    const timer = setTimeout(() => setIsLate(true), NOTICE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsLate(false);
    };
  }, [isOnline]);
  return { ...summary, isNoticeable: !isOnline && (isLate || summary.status === 'failed') };
}
