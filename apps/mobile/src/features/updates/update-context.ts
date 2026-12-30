import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { RelayFeatures } from '@tethercat/client';
import { usePlatform } from '../../lib/platform-context.js';
import { PhoneUpdate } from './phone-update.js';

/** 스스로 바뀌는 아이폰 웹 앱에서는 `undefined`입니다. */
export const UpdateContext = createContext<PhoneUpdate | undefined>(undefined);

/**
 * 앱을 켜거나 다시 열 때 새 버전을 확인합니다. `link`는 그때 닿는 중계 서버를 찾습니다. PC를 바꿔도 하던
 * 다운로드는 이어집니다.
 */
export function usePhoneUpdate(
  link: () => RelayFeatures['updates'] | undefined,
): PhoneUpdate | undefined {
  const platform = usePlatform();
  const { updater } = platform;
  const [update] = useState(() => updater && new PhoneUpdate(updater, link));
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
