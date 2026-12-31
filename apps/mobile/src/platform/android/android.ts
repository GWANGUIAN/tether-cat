import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { App } from '@capacitor/app';
import {
  CapacitorBarcodeScanner,
  CapacitorBarcodeScannerAndroidScanningLibrary,
  CapacitorBarcodeScannerTypeHint,
} from '@capacitor/barcode-scanner';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { type ConnectionStatus, Network } from '@capacitor/network';
import { tr } from '@tethercat/protocol';
import type { Platform, QrScan } from '../platform.js';
import { copyText } from '../copy-text.js';
import { idbStores } from '../idb-stores.js';
import { androidDictation } from './android-dictation.js';
import { saveFile, shareFile } from './android-files.js';
import { androidLock } from './android-lock.js';
import { androidNotifications } from './android-notifications.js';
import { androidUpdater } from './android-updater.js';
import { listenForLogins } from './login-return.js';
import { listenForShares } from './shared-content.js';
import { stopLater } from './stop-later.js';
import { System } from './system-plugin.js';

const PAIRING_KEY = 'pairing';

export const androidPlatform: Platform = {
  scanQr: async (): Promise<QrScan> => {
    try {
      const { ScanResult: text } = await CapacitorBarcodeScanner.scanBarcode({
        hint: CapacitorBarcodeScannerTypeHint.QR_CODE,
        scanInstructions: tr('PC 화면의 QR을 비춰 주세요', 'Point at the QR on your PC'),
        android: { scanningLibrary: CapacitorBarcodeScannerAndroidScanningLibrary.ZXING },
      });
      return { status: 'scanned', text };
    } catch (error) {
      return { status: errorCode(error) === SCAN_CANCELLED ? 'cancelled' : 'unavailable' };
    }
  },
  // Android Keystore의 키로 암호화하고, 백업되지 않는 폴더에 저장합니다.
  vault: {
    read: async () => (await SecureStorage.getItem(PAIRING_KEY)) ?? undefined,
    write: (value) => SecureStorage.setItem(PAIRING_KEY, value),
    delete: () => SecureStorage.removeItem(PAIRING_KEY),
  },
  stores: idbStores,
  deviceName: async () => {
    const { name, model } = await Device.getInfo();
    return name ?? model;
  },
  // Capacitor가 앱 밖의 주소를 가로채 폰의 기본 앱으로 엽니다.
  openLink: (url) => void window.open(url, '_blank', 'noopener'),
  copyText,
  saveFile,
  shareFile,
  keepsScrollPosition: true,
  secretInput: 'always',
  notifications: androidNotifications,
  lock: androidLock,
  onShare: (listener) => stopLater(listenForShares(listener)),
  login: {
    // 삼성 인터넷은 돌아오는 주소를 앱에 넘기지 않고 직접 엽니다. Chrome이 없으면 기본 브라우저로 엽니다.
    open: (url) => void System.openInChrome({ url }).catch(() => androidPlatform.openLink(url)),
    onReturn: (listener) => stopLater(listenForLogins(listener)),
  },
  dictation: androidDictation,
  updater: androidUpdater,
  // 앱을 새로 설치할 때만 버전이 바뀝니다.
  setBusy: () => {},
  applyTheme: (theme) => {
    const style = {
      system: SystemBarsStyle.Default,
      dark: SystemBarsStyle.Dark,
      light: SystemBarsStyle.Light,
    };
    void SystemBars.setStyle({ style: style[theme] });
  },
  applyLanguage: (language) => void System.setLanguage({ language }),
  onNetworkChange: (listener) => {
    // 신호 세기만 바뀌어도 알림이 오므로 네트워크의 종류가 바뀔 때만 전합니다.
    let last: ConnectionStatus['connectionType'] | undefined;
    const notify = ({ connected, connectionType }: ConnectionStatus) => {
      if (connectionType === last) return;
      last = connectionType;
      listener(connected);
    };
    void Network.getStatus().then(notify);
    return stopLater(Network.addListener('networkStatusChange', notify));
  },
  onResume: (listener) => stopLater(App.addListener('resume', listener)),
  onBack: (listener) =>
    stopLater(
      App.addListener('backButton', () => {
        if (!listener()) void App.minimizeApp();
      }),
    ),
};

/** 플러그인이 사용자가 스캔을 닫았을 때 주는 오류 코드입니다. */
const SCAN_CANCELLED = 'OS-PLUG-BARC-0006';

function errorCode(error: unknown): unknown {
  return typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
}
