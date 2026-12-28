import { createContext, useContext, useSyncExternalStore } from 'react';
import type { NotificationCenter, NotificationState } from './notification-center.js';

export const NotificationsContext = createContext<NotificationCenter | null>(null);

export function useNotifications(): [NotificationState, NotificationCenter] {
  const center = useContext(NotificationsContext);
  if (!center) throw new Error('NotificationsContext 안에서만 쓸 수 있습니다.');
  return [useSyncExternalStore(center.state.subscribe, center.state.get), center];
}
