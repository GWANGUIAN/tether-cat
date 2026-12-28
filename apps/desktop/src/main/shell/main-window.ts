import { join } from 'node:path';
import { app, BrowserWindow, nativeTheme, screen, session } from 'electron';
import type { PageId } from '../../shared/app-state.js';
import { NAVIGATE_CHANNEL } from '../../shared/ipc-channels.js';
import { type Bounds, fitToScreens, loadWindowState, saveWindowState } from './window-state.js';

export interface MainWindowOptions {
  appName: string;
  url: string;
  assetsDir: string;
  /** 크기와 위치를 기억하는 파일 */
  stateFile: string;
  /** 닫기 버튼이나 Alt+F4를 눌렀을 때 부릅니다. 창은 저절로 닫히지 않습니다. */
  onClose: () => void;
}

/** renderer의 상단바 높이와 같습니다(`app.css`의 `--titlebar-height`). */
const TITLE_BAR_HEIGHT = 40;
const DEFAULT_SIZE = { width: 920, height: 680 };
/** 이동하거나 크기를 바꾸는 동안 계속 쓰지 않습니다. */
const SAVE_DELAY_MS = 500;

/** Windows가 그리는 버튼의 색입니다. 상단바의 `surface`, 글자의 `text`, `text-muted` 토큰과 맞춥니다. */
const buttonColors = {
  light: { color: '#f8fafc', active: '#1e293b', inactive: '#94a3b8' },
  dark: { color: '#1e293b', active: '#f1f5f9', inactive: '#64748b' },
};

/** 창은 하나만 만들고, 닫으면 숨깁니다. 앱을 끝낼 때만 실제로 닫힙니다. */
export class MainWindow {
  readonly #options: MainWindowOptions;
  #window: BrowserWindow | undefined;
  #quitting = false;
  #saveTimer: NodeJS.Timeout | undefined;

  constructor(options: MainWindowOptions) {
    this.#options = options;
    app.on('before-quit', () => {
      this.#quitting = true;
      this.#save();
    });
    nativeTheme.on('updated', () => this.#paintButtons());
    // 화면은 알림, 카메라, 위치 같은 권한을 쓰지 않습니다.
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) =>
      respond(false),
    );
    session.defaultSession.setPermissionCheckHandler(() => false);
  }

  get current(): BrowserWindow | undefined {
    return this.#window;
  }

  /** `page`를 주면 그 화면으로 옮깁니다. 최초 설정 중에는 설정이 끝난 뒤에 보입니다. */
  show(page?: PageId): void {
    const window = (this.#window ??= this.#create());
    if (window.isMinimized()) window.restore();
    if (!window.isVisible() && !window.isMaximized()) {
      // 트레이에 있는 동안 모니터가 빠졌을 수 있습니다.
      const bounds = window.getBounds();
      const fitted = fitToScreens(bounds, workAreas());
      if (fitted !== bounds) placeWindow(window, fitted);
    }
    window.show();
    window.focus();
    if (page === undefined) return;
    const navigate = () => window.webContents.send(NAVIGATE_CHANNEL, page);
    if (window.webContents.isLoading()) window.webContents.once('did-finish-load', navigate);
    else navigate();
  }

  hide(): void {
    this.#save();
    this.#window?.hide();
  }

  send(channel: string, value: unknown): void {
    this.#window?.webContents.send(channel, value);
  }

  #create(): BrowserWindow {
    const { appName, url, assetsDir, stateFile, onClose } = this.#options;
    const saved = loadWindowState(stateFile);
    const bounds = saved && fitToScreens(saved.bounds, workAreas());
    const window = new BrowserWindow({
      ...(bounds ?? DEFAULT_SIZE),
      minWidth: 720,
      minHeight: 520,
      show: false,
      title: appName,
      icon: join(assetsDir, 'icon.ico'),
      // 최소화, 최대화, 닫기는 Windows가 그려야 창 맞춤 메뉴가 나옵니다.
      titleBarStyle: 'hidden',
      titleBarOverlay: { ...this.#buttonColors(true), height: TITLE_BAR_HEIGHT },
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#0F172A' : '#FFFFFF',
      webPreferences: {
        preload: join(import.meta.dirname, 'preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        devTools: !app.isPackaged,
      },
    });
    // 배율이 다른 모니터에서는 만들 때 준 크기가 어긋나 한 번 더 맞춥니다.
    if (bounds) placeWindow(window, bounds);
    if (saved?.maximized) window.maximize();
    window.removeMenu();
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.on('will-attach-webview', (event) => event.preventDefault());
    // 화면의 제목이 언어에 맞춘 이름을 덮어쓰지 않게 합니다.
    window.on('page-title-updated', (event) => event.preventDefault());
    window.on('focus', () => this.#paintButtons());
    window.on('blur', () => this.#paintButtons());
    window.on('move', () => this.#saveSoon());
    window.on('resize', () => this.#saveSoon());
    window.on('close', (event) => {
      if (this.#quitting) return;
      event.preventDefault();
      // 설치 프로그램이 트레이에 있는 앱을 끝낼 때는 물어볼 화면이 없습니다.
      if (window.isVisible()) onClose();
    });
    window.on('closed', () => {
      clearTimeout(this.#saveTimer);
      this.#window = undefined;
    });
    void window.loadURL(url);
    return window;
  }

  #buttonColors(isActive: boolean): { color: string; symbolColor: string } {
    const { color, active, inactive } =
      buttonColors[nativeTheme.shouldUseDarkColors ? 'dark' : 'light'];
    return { color, symbolColor: isActive ? active : inactive };
  }

  #paintButtons(): void {
    this.#window?.setTitleBarOverlay(this.#buttonColors(this.#window.isFocused()));
  }

  #saveSoon(): void {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => this.#save(), SAVE_DELAY_MS);
  }

  #save(): void {
    clearTimeout(this.#saveTimer);
    const window = this.#window;
    if (!window || window.isDestroyed()) return;
    try {
      saveWindowState(this.#options.stateFile, {
        bounds: window.getNormalBounds(),
        maximized: window.isMaximized(),
      });
    } catch (error) {
      // 위치를 기억하지 못해도 앱은 계속 동작해야 합니다.
      console.error('window state write failed', error);
    }
  }
}

/**
 * 기본 제목 표시줄을 숨긴 창은 `setBounds`를 부를 때마다 1px쯤 커집니다. 그대로 저장하면 켤 때마다
 * 커지므로 늘어난 만큼 빼고 다시 맞춥니다.
 */
function placeWindow(window: BrowserWindow, { x, y, width, height }: Bounds): void {
  window.setBounds({ x, y, width, height });
  const actual = window.getBounds();
  window.setBounds({ x, y, width: 2 * width - actual.width, height: 2 * height - actual.height });
}

function workAreas(): Bounds[] {
  const primary = screen.getPrimaryDisplay();
  const others = screen.getAllDisplays().filter(({ id }) => id !== primary.id);
  return [primary, ...others].map(({ workArea }) => workArea);
}
