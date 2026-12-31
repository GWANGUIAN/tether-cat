import { type PermissionStatus, PushNotifications } from '@capacitor/push-notifications';
import { uuidSchema } from '@tethercat/protocol';
import { z } from 'zod';
import type { NotificationPermission, PhoneNotifications } from '../notifications.js';
import { stopLater } from './stop-later.js';
import { System } from './system-plugin.js';
import { t } from '../../messages/index.js';

/** Firebase 설정 없이 빌드한 앱에서 푸시를 등록하면 앱이 꺼집니다. `scripts/gradle.mjs`가 정합니다. */
const isConfigured = import.meta.env['VITE_PUSH'] === 'on';
const TOKEN_TIMEOUT_MS = 15_000;
const LAST_OPENED = 'last-notification';

/** 종류마다 소리와 표시를 폰의 설정에서 따로 바꿀 수 있습니다. 중계 서버가 이 이름으로 보냅니다. */
const channels = [
  { id: 'attention', name: t('platform.needs-your-approval'), importance: 4 },
  { id: 'done', name: t('platform.task-finished'), importance: 3 },
  { id: 'failed', name: t('platform.task-failed'), importance: 3 },
] as const;

const openedSchema = z.object({
  id: z.string(),
  data: z.object({ ref: uuidSchema, pc: uuidSchema.optional() }),
});

export const androidNotifications: PhoneNotifications = {
  getPermission: async () =>
    isConfigured ? toPermission(await PushNotifications.checkPermissions()) : 'unavailable',
  requestPermission: async () =>
    isConfigured ? toPermission(await PushNotifications.requestPermissions()) : 'unavailable',
  getTarget: async ({ fcm }) => {
    if (!isConfigured || !fcm) return undefined;
    for (const channel of channels) {
      await PushNotifications.createChannel(channel);
    }
    return { service: 'fcm', token: await readToken() };
  },
  clearTarget: async () => {
    if (isConfigured) await PushNotifications.unregister();
  },
  onOpen: (listener) =>
    stopLater(
      PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        const opened = openedSchema.safeParse(notification).data;
        // 최근 앱에서 다시 열면 이전에 누른 알림이 또 옵니다.
        if (!opened || localStorage.getItem(LAST_OPENED) === opened.id) return;
        localStorage.setItem(LAST_OPENED, opened.id);
        const { ref, pc } = opened.data;
        listener({ ref, ...(pc !== undefined && { pcId: pc }) });
      }),
    ),
  clearDelivered: () => {
    if (isConfigured) void PushNotifications.removeAllDeliveredNotifications();
  },
  // 안드로이드는 남아 있는 알림으로 아이콘에 표시합니다.
  setBadge: () => {},
  openSettings: () => void System.openNotificationSettings(),
};

function toPermission({ receive }: PermissionStatus): NotificationPermission {
  if (receive === 'granted' || receive === 'denied') return receive;
  return 'prompt';
}

async function readToken(): Promise<string> {
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  const timer = setTimeout(() => reject(new Error('push token timeout')), TOKEN_TIMEOUT_MS);
  const listening = await Promise.all([
    PushNotifications.addListener('registration', ({ value }) => resolve(value)),
    PushNotifications.addListener('registrationError', () =>
      reject(new Error('push token failed')),
    ),
  ]);
  try {
    await PushNotifications.register();
    return await promise;
  } finally {
    clearTimeout(timer);
    for (const handle of listening) void handle.remove();
  }
}
