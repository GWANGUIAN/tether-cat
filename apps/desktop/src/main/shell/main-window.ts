import { join } from 'node:path';
import { app, BrowserWindow, nativeTheme, screen, session } from 'electron';
import type { Destination } from '../../shared/app-state.js';
import { NAVIGATE_CHANNEL } from '../../shared/ipc-channels.js';
import type { DesktopLook } from '../platform/desktop-look.js';
import { installEditMenu } from './edit-menu.js';
import { type Bounds, fitToScreens, loadWindowState, saveWindowState } from './window-state.js';

export interface MainWindowOptions {
  appName: string;
  url: string;
  assetsDir: string;
  look: DesktopLook;
  /** 크기와 위치를 기억하는 파일 */
  stateFile: string;
  /** 닫기 버튼이나 닫는 단축키(Alt+F4, ⌘W)를 눌렀을 때 부릅니다. 창은 저절로 닫히지 않습니다. */
  onClose: () => void;
  /** 화면을 처음 불러오거나 새로 고칩니다. 이전 화면에 보내던 것을 멈춰야 합니다. */
  onLoad: () => void;
}

const DEFAULT_SIZE = { width: 1200, height: 800 };
/** 이동하거나 크기를 바꾸는 동안 계속 쓰지 않습니다. */
const SAVE_DELAY_MS = 500;

/** 화면은 글을 복사하는 것 말고는 알림, 카메라, 위치 같은 권한을 쓰지 않습니다. */
const isAllowed = (permission: string) => permission === 'clipboard-sanitized-write';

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
    session.defaultSession.setPermissionRequestHandler((_contents, permission, respond) =>
      respond(isAllowed(permission)),
    );
    session.defaultSession.setPermissionCheckHandler((_contents, permission) =>
      isAllowed(permission),
    );
  }

  get current(): BrowserWindow | undefined {
    return this.#window;
  }

  /** `destination`을 주면 그곳으로 옮깁니다. 최초 설정 중에는 설정이 끝난 뒤에 보입니다. */
  show(destination?: Destination): void {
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
    if (destination === undefined) return;
    const navigate = () => window.webContents.send(NAVIGATE_CHANNEL, destination);
    if (window.webContents.isLoading()) window.webContents.once('did-finish-load', navigate);
    else navigate();
  }

  hide(): void {
    this.#save();
    if (this.#window) this.#options.look.hideWindow(this.#window);
  }

  send(channel: string, value: unknown): void {
    this.#window?.webContents.send(channel, value);
  }

  #create(): BrowserWindow {
    const { appName, url, assetsDir, stateFile, look, onClose, onLoad } = this.#options;
    const saved = loadWindowState(stateFile);
    const bounds = saved && fitToScreens(saved.bounds, workAreas());
    const window = new BrowserWindow({
      ...(bounds ?? DEFAULT_SIZE),
      minWidth: 720,
      minHeight: 520,
      show: false,
      title: appName,
      ...look.windowOptions(assetsDir),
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
    installEditMenu(window.webContents);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
      if (isMainFrame && !isSameDocument) onLoad();
    });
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

  #paintButtons(): void {
    if (this.#window) this.#options.look.paintButtons(this.#window);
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
