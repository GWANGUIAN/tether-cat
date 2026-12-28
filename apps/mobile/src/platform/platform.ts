import type { LocalStore, SecretVault } from '@tethercat/client';
import type { ThemePreference } from '@tethercat/ui';

export type QrScan =
  | { status: 'scanned'; text: string }
  | { status: 'cancelled' }
  /** 카메라 권한이 없거나 카메라를 쓸 수 없습니다. 코드로 연결해야 합니다. */
  | { status: 'unavailable' };

/** 받는 것을 그만두는 함수입니다. */
export type Unsubscribe = () => void;

export interface LocalFile {
  name: string;
  mime: string;
  data: Uint8Array<ArrayBuffer>;
}

/** 폰의 기능입니다. 화면 코드는 Capacitor를 직접 쓰지 않고 이것만 씁니다. */
export interface Platform {
  scanQr(): Promise<QrScan>;
  vault: SecretVault;
  openStore(): Promise<LocalStore>;
  /** PC의 폰 목록에 보일 이름입니다. */
  deviceName(): Promise<string>;
  /** 웹 주소를 폰의 브라우저로 엽니다. 앱 안에서는 다른 주소로 이동하지 않습니다. */
  openLink: (url: string) => void;
  /** 클립보드에 넣었으면 `true`입니다. */
  copyText: (text: string) => Promise<boolean>;
  /** 사용자가 고른 곳에 저장합니다. 고르지 않고 닫으면 `false`입니다. */
  saveFile: (file: LocalFile) => Promise<boolean>;
  /** 다른 앱으로 보내는 창을 엽니다. */
  shareFile: (file: LocalFile) => Promise<void>;
  /** 상태 표시줄의 글자색을 테마에 맞춥니다. */
  applyTheme(theme: ThemePreference): void;
  /** 지금 상태를 먼저 알리고, 끊기거나 Wi-Fi와 모바일 데이터 사이를 오갈 때 다시 알립니다. */
  onNetworkChange(listener: (online: boolean) => void): Unsubscribe;
  /** 앱이 다시 앞으로 왔을 때입니다. */
  onResume(listener: () => void): Unsubscribe;
  /** 안드로이드의 뒤로 가기입니다. `false`를 돌려주면 앱을 닫지 않고 뒤로 보냅니다. */
  onBack(listener: () => boolean): Unsubscribe;
}
