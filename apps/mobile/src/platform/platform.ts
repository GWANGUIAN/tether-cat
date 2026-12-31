import type { LocalStore, SecretVault } from '@tethercat/client';
import type { Language } from '@tethercat/i18n';
import type { ConnectorLoginAnswer } from '@tethercat/protocol';
import type { ThemePreference } from '@tethercat/ui';
import type { Dictation } from './dictation.js';
import type { DeviceLock } from './device-lock.js';
import type { PhoneNotifications } from './notifications.js';
import type { Updater } from './updater.js';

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

/** 다른 앱에서 공유한 것입니다. */
export interface SharedContent {
  /** 파일만 공유했으면 비어 있습니다. */
  text: string;
  files: readonly File[];
  /** 읽지 못한 파일의 수입니다. */
  failed: number;
}

/** PC마다 하나씩 두는 대화 저장소입니다. */
export interface PhoneStores {
  open: (name: string) => Promise<LocalStore>;
  /** 통째로 지웁니다. 열어 둔 저장소는 더 쓸 수 없습니다. */
  delete: (name: string) => Promise<void>;
  /** 이 폰에 남아 있는 저장소의 이름입니다. */
  list: () => Promise<string[]>;
}

/** 폰의 기능입니다. 화면 코드는 Capacitor를 직접 쓰지 않고 이것만 씁니다. */
export interface Platform {
  scanQr(): Promise<QrScan>;
  vault: SecretVault;
  stores: PhoneStores;
  /** PC의 폰 목록에 보일 이름입니다. */
  deviceName(): Promise<string>;
  /** 웹 주소를 폰의 브라우저로 엽니다. 앱 안에서는 다른 주소로 이동하지 않습니다. */
  openLink: (url: string) => void;
  /** 클립보드에 넣었으면 `true`입니다. */
  copyText: (text: string) => Promise<boolean>;
  /**
   * 사용자가 고른 곳에 저장합니다. 고르지 않고 닫으면 `false`입니다. 저장하는 창이 따로 없는 기기에는
   * 없습니다.
   */
  saveFile?: (file: LocalFile) => Promise<boolean>;
  /** 다른 앱으로 보내는 창을 엽니다. */
  shareFile: (file: LocalFile) => Promise<void>;
  /**
   * 대화가 늘거나 화면 높이가 바뀔 때 브라우저가 보던 자리를 지키는지입니다. 아이폰은 지키지 않아
   * 화면이 직접 되돌립니다.
   */
  keepsScrollPosition: boolean;
  /** 로그인 값을 이 폰에서 입력할 수 있는지입니다. `opt-in`이면 설정에서 켜야 합니다. */
  secretInput: 'always' | 'opt-in';
  notifications: PhoneNotifications;
  lock: DeviceLock;
  /** 다른 앱에서 공유한 글과 파일입니다. 공유 목록에 나타날 수 없는 아이폰에는 없습니다. */
  onShare?: (listener: (shared: SharedContent) => void) => Unsubscribe;
  /**
   * 폰의 브라우저에서 연동에 로그인하고 앱으로 돌아오는 방법입니다. 다른 앱도 돌아오는 주소를 열 수 있으므로
   * 시작한 로그인의 답인지 확인해야 합니다. 앱이 주소를 받을 수 없는 아이폰에는 없습니다.
   */
  login?: {
    /** 앱으로 돌아올 수 있는 브라우저로 엽니다. */
    open: (url: string) => void;
    onReturn: (listener: (answer: ConnectorLoginAnswer) => void) => Unsubscribe;
  };
  /** 음성 입력입니다. 키보드의 받아쓰기를 쓰는 아이폰에는 없습니다. */
  dictation?: Dictation;
  updater?: Updater;
  /** 채팅을 보거나 작업이 진행 중인지 알립니다. 웹 앱은 그동안 새 버전으로 바꾸지 않습니다. */
  setBusy(busy: boolean): void;
  /** 상태 표시줄의 글자색을 테마에 맞춥니다. */
  applyTheme(theme: ThemePreference): void;
  /** 운영체제가 이 앱에 보여 주는 문구도 앱의 언어로 맞춥니다. */
  applyLanguage?(language: Language): void;
  /** 지금 상태를 먼저 알리고, 끊기거나 Wi-Fi와 모바일 데이터 사이를 오갈 때 다시 알립니다. */
  onNetworkChange(listener: (online: boolean) => void): Unsubscribe;
  /** 앱이 다시 앞으로 왔을 때입니다. */
  onResume(listener: () => void): Unsubscribe;
  /** 뒤로 가기입니다. `false`를 돌려주면 안드로이드에서는 앱을 닫지 않고 뒤로 보냅니다. */
  onBack(listener: () => boolean): Unsubscribe;
}
