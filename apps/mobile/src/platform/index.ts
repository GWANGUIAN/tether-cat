import { Capacitor } from '@capacitor/core';
import type { Platform } from './platform.js';
export type { UpdateDownload, Updater } from './updater.js';

export type { DeviceLock } from './device-lock.js';
export type { Dictation, DictationEnd, DictationSession } from './dictation.js';
export type {
  NotificationPermission,
  OpenedNotification,
  PhoneNotifications,
} from './notifications.js';
export type { LocalFile, PhoneStores, Platform, QrScan, SharedContent } from './platform.js';

/** 안드로이드 앱, 아이폰 웹 앱, 개발용 PC 브라우저 중 실행 중인 곳의 구현을 불러옵니다. */
export async function loadPlatform(): Promise<Platform> {
  // 빌드할 때 정해지므로 안드로이드 앱과 웹 앱에는 서로의 구현이 들어가지 않습니다.
  if (import.meta.env.VITE_TARGET === 'web') return (await import('./web/web.js')).webPlatform;
  if (Capacitor.isNativePlatform()) return (await import('./android/android.js')).androidPlatform;
  // 배포하는 앱에는 비밀 값을 평문으로 두는 대체 구현이 들어가지 않습니다.
  if (import.meta.env.DEV) return (await import('./browser.js')).browserPlatform;
  throw new Error('폰에서만 실행할 수 있습니다.');
}
