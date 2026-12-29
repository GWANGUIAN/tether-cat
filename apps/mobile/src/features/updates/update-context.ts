import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { SyncClient } from '@tethercat/client';
import { usePlatform } from '../../lib/platform-context.js';
import { PhoneUpdate } from './phone-update.js';

/** 스스로 바뀌는 아이폰 웹 앱에서는 `undefined`입니다. */
export const UpdateContext = createContext<PhoneUpdate | undefined>(undefined);

/** 앱을 켜거나 다시 열 때 새 버전을 확인합니다. */
export function usePhoneUpdate(client: SyncClient): PhoneUpdate | undefined {
  const platform = usePlatform();
  const { updater } = platform;
  const [update] = useState(() => updater && new PhoneUpdate(updater, () => client.updates));
  useEffect(() => {
    void update?.checkQuietly();
    return platform.onResume(() => void update?.checkQuietly());
  }, [update, platform]);
  return update;
}

export function useUpdate(): PhoneUpdate | undefined {
  return useContext(UpdateContext);
}

export function useUpdateState(update: PhoneUpdate) {
  return useSyncExternalStore(update.state.subscribe, update.state.get);
}
