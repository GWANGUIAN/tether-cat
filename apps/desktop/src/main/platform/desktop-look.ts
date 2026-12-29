import type { BrowserWindow, BrowserWindowConstructorOptions, NativeImage } from 'electron';
import type { PageId } from '../../shared/app-state.js';
import type { TrayStatus } from '../shell/tray-menu.js';

export interface AppMenuActions {
  open(page?: PageId): void;
  quit(): void;
}

/** 운영체제마다 다른 모양과 습관입니다. Electron을 쓰므로 `Platform`과 나눠, 나머지는 Electron 없이 시험합니다. */
export interface DesktopLook {
  /** 앱이 준비되기 전에 부릅니다. 개발 실행이 설치한 앱의 것을 건드리지 않게 이름을 나눕니다. */
  setAppId(appId: string): void;
  /** 개발 실행에서도 고양이 아이콘을 보입니다. */
  showDevIcon(assetsDir: string, appId: string): Promise<void>;
  /** 상단바 버튼과 창 아이콘입니다. */
  windowOptions(assetsDir: string): BrowserWindowConstructorOptions;
  /** 테마나 포커스가 바뀌면 운영체제가 그리는 버튼의 색을 맞춥니다. */
  paintButtons(window: BrowserWindow): void;
  hideWindow(window: BrowserWindow): void;
  trayImage(assetsDir: string, status: TrayStatus): NativeImage;
  /** 아이콘을 누르면 창을 엽니다. 아니면 메뉴가 열립니다. */
  opensOnTrayClick: boolean;
  installAppMenu(appName: string, actions: AppMenuActions): void;
  /** 컴퓨터에 로그인할 때 저절로 켜졌으면 창을 띄우지 않습니다. */
  startedAtLogin(): boolean;
  launchAtLogin(): boolean;
  setLaunchAtLogin(enabled: boolean): void;
  /** 다시 켤 때 넘길 인자입니다. 로그인할 때 켠 표시는 빼서 창이 뜨게 합니다. */
  relaunchArgs(): string[];
  openFolderPermissions(): Promise<void>;
  /** 앱을 정리한 뒤에 부릅니다. 확인을 마친 설치 파일을 열고, 열지 못하면 `false`입니다. */
  startInstaller(installer: string): Promise<boolean>;
}
