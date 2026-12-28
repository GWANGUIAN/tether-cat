import type { SyncClient } from '@tethercat/client';
import type { MyInfo } from '@tethercat/protocol';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { errorMessage } from '../../lib/errors.js';

export interface MyInfoState {
  /** PC에서 받기 전이면 `undefined`입니다. */
  info: MyInfo | undefined;
  error: string | undefined;
  /** 지금 PC의 값을 읽거나 바꿀 수 있습니다. */
  isOnline: boolean;
  /** 바꾸고 PC에 남은 결과를 다시 읽습니다. 바꾸지 못하면 오류를 던집니다. */
  change: (work: () => Promise<void>) => Promise<void>;
  reload: () => void;
}

/** 화면을 여는 동안만 메모리에 둡니다. 닫으면 버리고, 폰의 저장소에는 넣지 않습니다. */
export function useMyInfo(client: SyncClient, isOpen: boolean): MyInfoState {
  const { synced, connection } = useSyncExternalStore(client.subscribe, client.getState);
  const isOnline = synced && connection.status === 'online';
  const [info, setInfo] = useState<MyInfo>();
  const [error, setError] = useState<string>();
  /** 늦게 온 이전 답이 새 값을 덮거나, 닫은 뒤에 값이 남지 않게 합니다. */
  const latest = useRef(0);

  const load = useCallback((): Promise<void> => {
    const turn = ++latest.current;
    const show = (next: MyInfo | undefined, message?: string) => {
      if (turn !== latest.current) return;
      if (next) setInfo(next);
      setError(message);
    };
    return client.readMyInfo().then(show, (reason: unknown) => {
      show(undefined, errorMessage(reason));
    });
  }, [client]);

  useEffect(() => {
    if (isOpen && isOnline) void load();
  }, [isOpen, isOnline, load]);

  useEffect(() => {
    if (!isOpen) return undefined;
    return () => {
      latest.current += 1;
      setInfo(undefined);
      setError(undefined);
    };
  }, [isOpen]);

  const change = useCallback(
    async (work: () => Promise<void>) => {
      await work();
      await load();
    },
    [load],
  );
  return { info, error, isOnline, change, reload: () => void load() };
}
