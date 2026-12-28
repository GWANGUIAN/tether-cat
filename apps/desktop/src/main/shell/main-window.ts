import { join } from 'node:path';
import { app, BrowserWindow, nativeTheme, session } from 'electron';

export interface MainWindowOptions {
  url: string;
  assetsDir: string;
  /** 창을 닫아 트레이로 내려갈 때 부릅니다. */
  onHide: () => void;
}

/** 창은 하나만 만들고, 닫으면 숨깁니다. 앱을 끝낼 때만 실제로 닫힙니다. */
export class MainWindow {
  readonly #options: MainWindowOptions;
  #window: BrowserWindow | undefined;
  #quitting = false;

  constructor(options: MainWindowOptions) {
    this.#options = options;
    app.on('before-quit', () => {
      this.#quitting = true;
    });
    // 화면은 알림, 카메라, 위치 같은 권한을 쓰지 않습니다.
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) =>
      respond(false),
    );
    session.defaultSession.setPermissionCheckHandler(() => false);
  }

  get current(): BrowserWindow | undefined {
    return this.#window;
  }

  show(): void {
    const window = (this.#window ??= this.#create());
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }

  send(channel: string, value: unknown): void {
    this.#window?.webContents.send(channel, value);
  }

  #create(): BrowserWindow {
    const { url, assetsDir, onHide } = this.#options;
    const window = new BrowserWindow({
      width: 920,
      height: 680,
      minWidth: 720,
      minHeight: 520,
      show: false,
      title: 'TetherCat',
      icon: join(assetsDir, 'icon-256.png'),
      autoHideMenuBar: true,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#0F172A' : '#FFFFFF',
      webPreferences: {
        preload: join(import.meta.dirname, 'preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        devTools: !app.isPackaged,
      },
    });
    window.removeMenu();
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.on('will-attach-webview', (event) => event.preventDefault());
    window.on('close', (event) => {
      if (this.#quitting) return;
      event.preventDefault();
      window.hide();
      onHide();
    });
    window.on('closed', () => {
      this.#window = undefined;
    });
    void window.loadURL(url);
    return window;
  }
}
