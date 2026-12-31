import { currentLanguage } from '@tethercat/i18n';
import { uuidSchema } from '@tethercat/protocol';
import { type PushTarget, pushTargetSchema } from '@tethercat/protocol/relay';
import type {
  NotificationPermission,
  OpenedNotification,
  PhoneNotifications,
} from '../notifications.js';

/** 알림을 누르면 이 이름으로 식별자와 PC의 ID가 붙은 주소가 열립니다. */
const PARAMETER = 'notification';
const PC_PARAMETER = 'pc';

let opened = takeOpened();

/** 홈 화면에 추가한 웹 앱의 웹 푸시입니다. 표시는 iOS가 직접 합니다(선언형 웹 푸시). */
export const webNotifications: PhoneNotifications = {
  getPermission: async () =>
    'Notification' in window && 'PushManager' in window
      ? toPermission(Notification.permission)
      : 'unavailable',
  requestPermission: async () => toPermission(await Notification.requestPermission()),
  getTarget: async ({ vapidPublicKey }, isInUse) => {
    if (vapidPublicKey === undefined) return undefined;
    const manager = await pushManager();
    const existing = await manager.getSubscription();
    if (existing && usesKey(existing, vapidPublicKey)) return toTarget(existing);
    // 다른 키로 구독한 주소에는 이 중계 서버가 보낼 수 없습니다. 구독은 하나만 둘 수 있습니다.
    if (existing && isInUse) return 'conflict';
    await existing?.unsubscribe();
    return toTarget(
      await manager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidPublicKey }),
    );
  },
  clearTarget: async () => {
    if (!('PushManager' in window)) return;
    await (await (await pushManager()).getSubscription())?.unsubscribe();
  },
  onOpen: (listener) => {
    // 알림을 누르면 화면을 새로 열므로 시작할 때 한 번만 옵니다.
    const first = opened;
    opened = undefined;
    if (first) listener(first);
    return () => {};
  },
  clearDelivered: () => void closeDelivered(),
  setBadge: (count) => {
    // 알림을 허용하지 않았으면 표시할 수 없습니다.
    if ('setAppBadge' in navigator) navigator.setAppBadge(count).catch(() => {});
  },
};

function takeOpened(): OpenedNotification | undefined {
  const url = new URL(window.location.href);
  const ref = uuidSchema.safeParse(url.searchParams.get(PARAMETER)).data;
  const pcId = uuidSchema.safeParse(url.searchParams.get(PC_PARAMETER)).data;
  if (!url.searchParams.has(PARAMETER)) return undefined;
  // 새로 고침해도 같은 곳으로 다시 가지 않게 합니다.
  url.searchParams.delete(PARAMETER);
  url.searchParams.delete(PC_PARAMETER);
  history.replaceState(history.state, '', url);
  return ref === undefined ? undefined : { ref, ...(pcId !== undefined && { pcId }) };
}

const toPermission = (permission: globalThis.NotificationPermission): NotificationPermission =>
  permission === 'default' ? 'prompt' : permission;

/** 선언형 웹 푸시는 서비스 워커 없이도 구독합니다. 둘 다 있으면 같은 구독입니다. */
async function pushManager(): Promise<PushManager> {
  if ('pushManager' in window && window.pushManager instanceof PushManager) {
    return window.pushManager;
  }
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) throw new Error('푸시를 받을 서비스 워커가 없습니다.');
  return registration.pushManager;
}

function usesKey({ options }: PushSubscription, publicKey: string): boolean {
  const key = options.applicationServerKey;
  return key !== null && toBase64Url(key) === publicKey;
}

function toTarget(subscription: PushSubscription): PushTarget {
  const [p256dh, auth] = [subscription.getKey('p256dh'), subscription.getKey('auth')];
  return pushTargetSchema.parse({
    service: 'webpush',
    endpoint: subscription.endpoint,
    p256dh: p256dh && toBase64Url(p256dh),
    auth: auth && toBase64Url(auth),
    language: currentLanguage(),
  });
}

const toBase64Url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

async function closeDelivered(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  for (const notification of (await registration?.getNotifications()) ?? []) notification.close();
}
