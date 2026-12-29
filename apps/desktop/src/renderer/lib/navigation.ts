import { useSyncExternalStore } from 'react';
import type { PageId } from '../../shared/app-state.js';
import { desktop } from './desktop.js';

interface Navigation {
  /** 열려 있는 설정 창의 화면입니다. */
  settings: PageId | undefined;
  /** 알림을 눌러 열어 달라고 한 방입니다. */
  requestedRoom: string | undefined;
}

// 트레이와 알림은 화면을 그리기 전에도 올 수 있어 화면 밖에 둡니다.
let current: Navigation = { settings: undefined, requestedRoom: undefined };
const listeners = new Set<() => void>();
const change = (next: Partial<Navigation>) => {
  current = { ...current, ...next };
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const openSettings = (page: PageId) => change({ settings: page });
export const closeSettings = () => change({ settings: undefined });
export const finishRoomRequest = () => change({ requestedRoom: undefined });
export const useNavigation = () => useSyncExternalStore(subscribe, () => current);

desktop.onNavigate((destination) => {
  if ('page' in destination) openSettings(destination.page);
  else change({ settings: undefined, requestedRoom: destination.roomId });
});
