import path from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, nativeImage, Tray } from 'electron';
import QRCode from 'qrcode';
import { loadConfig } from './config.js';
import { TetherCore } from './core.js';

const root = path.join(import.meta.dirname, '..');
let core: TetherCore | undefined;
let win: BrowserWindow | undefined;
let tray: Tray | undefined;
let startError = '';
let quitting = false;

function showWindow() {
  if (win) {
    win.show();
    win.focus();
    return;
  }
  win = new BrowserWindow({
    width: 460,
    height: 720,
    title: 'TetherCat PoC',
    icon: path.join(root, 'assets/icon.png'),
    autoHideMenuBar: true,
    backgroundColor: '#F8FAFC',
    webPreferences: { preload: path.join(root, 'renderer/preload.cjs'), contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  void win.loadFile(path.join(root, 'renderer/index.html'));
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault(); // 닫아도 트레이에서 계속 동작한다
    win?.hide();
  });
  win.on('closed', () => (win = undefined));
}

const state = () => ({ error: startError, ...(core?.state ?? {}) });

function refresh() {
  const s = core?.state;
  tray?.setToolTip(`TetherCat: ${startError ? '시작 실패' : s?.running ? '작업 중' : s?.connected ? '폰 연결됨' : '폰 연결 대기'}`);
  win?.webContents.send('state', state());
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWindow);
  app.on('window-all-closed', () => {});
  app.on('before-quit', (e) => {
    if (quitting) return;
    e.preventDefault();
    quitting = true;
    void Promise.race([core?.stop(), new Promise((r) => setTimeout(r, 5_000))]).finally(() => app.quit());
  });

  void app.whenReady().then(async () => {
    tray = new Tray(nativeImage.createFromPath(path.join(root, 'assets/tray.png')));
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '열기', click: showWindow },
        { label: '작업 취소', click: () => core?.cancel() },
        { type: 'separator' },
        { label: '종료', click: () => app.quit() },
      ]),
    );
    tray.on('click', showWindow);

    ipcMain.handle('state', state);
    ipcMain.handle('pair', async () => {
      if (!core) return null;
      const { link, expiresAt } = core.createLink();
      return { link, expiresAt, qr: await QRCode.toDataURL(link, { width: 260, margin: 1, color: { dark: '#1E293B' } }) };
    });
    ipcMain.handle('unpair', () => core?.unpair());
    ipcMain.handle('cancel', () => core?.cancel());

    try {
      core = await TetherCore.start(loadConfig());
      core.on('change', refresh);
      core.on('log', refresh);
    } catch (e) {
      startError = (e as NodeJS.ErrnoException).code === 'EADDRINUSE'
        ? '포트를 다른 프로그램이 사용 중입니다. config.json의 port를 바꿔 주세요.'
        : `시작하지 못했습니다: ${(e as Error).message}`;
    }
    refresh();
    showWindow();
  });
}
