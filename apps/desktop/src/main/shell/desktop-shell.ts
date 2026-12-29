import type { AppState, Destination } from '../../shared/app-state.js';

export interface Confirmation {
  title: string;
  /** 누르면 무슨 일이 일어나는지 적습니다. */
  detail: string;
  actionLabel: string;
}

export interface DesktopNotification {
  title: string;
  body: string;
  /** 누르면 엽니다. */
  opens: Destination;
}

/** 운영체제와 Electron에 부탁하는 일입니다. 나머지 코드는 이것만 알아 Electron 없이 시험합니다. */
export interface DesktopShell {
  /** 고르지 않으면 `undefined`입니다. */
  pickFolder(): Promise<string | undefined>;
  /** 백업을 저장할 곳을 고르게 합니다. 이미 있는 파일이면 바꿀지 운영체제가 묻습니다. */
  pickBackupTarget(defaultName: string): Promise<string | undefined>;
  /** 받은 파일을 저장할 곳을 고르게 합니다. `defaultName`에는 경로가 없어야 합니다. */
  pickSaveTarget(defaultName: string): Promise<string | undefined>;
  pickBackup(): Promise<string | undefined>;
  openFolder(path: string): Promise<void>;
  /** 파일이 있는 폴더를 열고 그 파일을 고른 채로 보여 줍니다. 파일을 열지 않습니다. */
  revealFile(path: string): void;
  /** 이 앱의 폴더 접근을 허용하는 운영체제 설정을 엽니다. 그런 설정이 없으면 아무 일도 하지 않습니다. */
  openFolderPermissions(): Promise<void>;
  /** 기본 브라우저로 엽니다. */
  openUrl(url: string): Promise<void>;
  isScreenLocked(): boolean;
  applyTheme(theme: AppState['settings']['theme']): void;
  /** 등록할 수 없는 개발 실행이면 `null`입니다. */
  launchAtLogin(): boolean | null;
  setLaunchAtLogin(enabled: boolean): void;
  /** 취소하면 `false`입니다. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** 창을 닫을 때 할 일을 고르게 합니다. 취소하면 `undefined`입니다. */
  chooseCloseAction(): Promise<'tray' | 'quit' | undefined>;
  /** 켜면 PC가 저절로 절전하지 않습니다. 화면은 평소처럼 꺼집니다. */
  setKeepAwake(enabled: boolean): void;
  hideWindow(): void;
  /** 사용자가 이 앱의 창을 쓰고 있습니다. */
  isWindowFocused(): boolean;
  /** 돌려받은 함수로 알림을 거둡니다. */
  notify(notification: DesktopNotification): () => void;
  /** 창이 없어도 계속 동작한다고 알립니다. */
  notifyHidden(): void;
  quit(): void;
  restart(): void;
  /** 앱을 끝낸 뒤 설치 파일을 엽니다. Windows는 설치하고 새 버전을 켜고, 맥은 사용자가 앱을 바꿉니다. */
  installUpdate(installer: string): void;
}
