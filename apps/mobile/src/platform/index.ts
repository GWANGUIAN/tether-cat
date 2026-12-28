import { Capacitor } from '@capacitor/core';
import type { Platform } from './platform.js';

export type { LocalFile, Platform, QrScan } from './platform.js';

/** 폰에서는 실제 기능을, PC 브라우저로 개발할 때는 대체 구현을 불러옵니다. */
export async function loadPlatform(): Promise<Platform> {
  if (Capacitor.isNativePlatform()) return (await import('./android.js')).androidPlatform;
  // 배포하는 앱에는 비밀 값을 평문으로 두는 대체 구현이 들어가지 않습니다.
  if (import.meta.env.DEV) return (await import('./browser.js')).browserPlatform;
  throw new Error('폰에서만 실행할 수 있습니다.');
}
