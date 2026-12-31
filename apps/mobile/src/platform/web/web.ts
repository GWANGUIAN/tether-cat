import { tr } from '@tethercat/protocol';
import type { LocalFile, Platform } from '../platform.js';
import { copyText } from '../copy-text.js';
import { idbStores } from '../idb-stores.js';
import { listenBackGesture } from './back-gesture.js';
import { createKeyVault } from './key-vault.js';
import { passkeyLock } from './passkey-lock.js';
import { scanQr } from './scan-qr.js';
import { setBusy } from './updates.js';
import { webNotifications } from './web-notifications.js';

/** 아이폰의 홈 화면에서 연 웹 앱입니다. */
export const webPlatform: Platform = {
  scanQr,
  vault: createKeyVault(),
  stores: idbStores,
  // 아이폰은 기기의 이름을 웹에 알려 주지 않습니다.
  deviceName: async () =>
    /iPhone/.test(navigator.userAgent) ? tr('아이폰', 'iPhone') : tr('아이패드', 'iPad'),
  openLink: (url) => void window.open(url, '_blank', 'noopener'),
  copyText,
  // 아이폰의 공유 창에 "파일에 저장"과 "이미지 저장"이 함께 있어 `saveFile`을 두지 않습니다.
  shareFile,
  keepsScrollPosition: false,
  secretInput: 'opt-in',
  notifications: webNotifications,
  lock: passkeyLock,
  setBusy,
  applyTheme,
  onNetworkChange: (listener) => {
    const notify = () => listener(navigator.onLine);
    notify();
    window.addEventListener('online', notify);
    window.addEventListener('offline', notify);
    return () => {
      window.removeEventListener('online', notify);
      window.removeEventListener('offline', notify);
    };
  },
  onResume: (listener) => {
    const notify = () => {
      if (!document.hidden) listener();
    };
    document.addEventListener('visibilitychange', notify);
    return () => document.removeEventListener('visibilitychange', notify);
  },
  onBack: listenBackGesture,
};

async function shareFile({ name, mime, data }: LocalFile): Promise<void> {
  const files = [new File([data], name, { type: mime })];
  if (!navigator.canShare?.({ files }))
    throw new Error(tr('이 파일은 공유할 수 없습니다.', 'This file can’t be shared.'));
  try {
    await navigator.share({ files });
  } catch (error) {
    // 고르지 않고 닫은 것은 실패가 아닙니다.
    if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
  }
}

/** 상태 표시줄의 바탕을 화면과 같은 색으로 맞춥니다. */
function applyTheme(): void {
  const meta =
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]') ??
    document.head.appendChild(
      Object.assign(document.createElement('meta'), { name: 'theme-color' }),
    );
  meta.content = getComputedStyle(document.body).backgroundColor;
}

// 폰의 설정을 따를 때 밝기가 바뀌면 함께 바꿉니다. 직접 고른 테마면 같은 색이 다시 들어갑니다.
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
