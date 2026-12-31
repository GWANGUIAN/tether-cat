import { tr } from '@tethercat/protocol';
import type { LocalFile, Platform } from './platform.js';
import { copyText } from './copy-text.js';
import { idbStores } from './idb-stores.js';

const PAIRING_KEY = 'tethercat:dev-pairing';

/** PC 브라우저에서 화면을 만들 때 씁니다. 기기 키를 암호화하지 않으므로 개발에만 씁니다. */
export const browserPlatform: Platform = {
  scanQr: async () => {
    const text = window.prompt(
      tr('PC의 QR 내용을 붙여 넣으세요.', 'Paste the content of the QR on your PC.'),
    );
    return text === null ? { status: 'cancelled' } : { status: 'scanned', text };
  },
  vault: {
    // 새로 고침해도 남고, 탭을 닫으면 사라집니다.
    read: async () => sessionStorage.getItem(PAIRING_KEY) ?? undefined,
    write: async (value) => sessionStorage.setItem(PAIRING_KEY, value),
    delete: async () => sessionStorage.removeItem(PAIRING_KEY),
  },
  stores: idbStores,
  deviceName: async () => tr('개발용 브라우저', 'Development browser'),
  openLink: (url) => void window.open(url, '_blank', 'noopener'),
  copyText,
  saveFile: async (file) => {
    download(file);
    return true;
  },
  // PC 브라우저에는 공유 창이 없는 경우가 많습니다.
  shareFile: async (file) => download(file),
  keepsScrollPosition: true,
  secretInput: 'always',
  // PC 브라우저에서는 쓰지 않습니다. 실기기나 테스트에서 확인합니다.
  notifications: {
    getPermission: async () => 'unavailable',
    requestPermission: async () => 'unavailable',
    getTarget: async () => undefined,
    clearTarget: async () => {},
    onOpen: () => () => {},
    clearDelivered: () => {},
    setBadge: () => {},
  },
  lock: {
    kind: 'device',
    isAvailable: async () => false,
    prepare: async () => false,
    verify: async () => false,
    reset: () => {},
    canAskWithoutTap: false,
  },
  // 앱을 새로 설치할 때만 버전이 바뀝니다.
  setBusy: () => {},
  applyTheme: () => {},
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
  onBack: (listener) => {
    const notify = () => void listener();
    window.addEventListener('popstate', notify);
    return () => window.removeEventListener('popstate', notify);
  },
};

function download({ name, mime, data }: LocalFile): void {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
