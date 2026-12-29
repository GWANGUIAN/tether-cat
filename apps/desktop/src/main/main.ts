import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { app, dialog, Notification, powerMonitor, safeStorage, shell as system } from 'electron';
import { appNameFor } from '../shared/app-name.js';
import { STATE_CHANNEL } from '../shared/ipc-channels.js';
import { MigrationError, NewerDatabaseError } from './adapters/store-sqlite/database.js';
import { RestoreError } from './backup/restore-backup.js';
import { bootstrap, type DesktopApp } from './bootstrap.js';
import { DiagnosticLog } from './diagnostic-log.js';
import { registerIpc } from './ipc/register-ipc.js';
import { resolveDataPaths } from './paths.js';
import { createElectronShell, HIDDEN_FLAG } from './shell/electron-shell.js';
import { MainWindow } from './shell/main-window.js';
import {
  declareRendererScheme,
  RENDERER_ORIGIN,
  serveRenderer,
} from './shell/renderer-protocol.js';
import { createTray } from './shell/tray.js';

const STOP_TIMEOUT_MS = 5_000;

// 아래 설정은 앱이 준비되기 전에 끝나야 합니다. 하나만 실행하는 잠금도 이 폴더를 기준으로 합니다.
const paths = resolveDataPaths(app.isPackaged);
app.setPath('userData', paths.electron);
// 개발 실행이 설치한 앱과 같은 ID를 쓰면 알림을 띄울 때 Electron이 만드는 바로 가기 때문에 설치한 앱의
// 작업 표시줄 아이콘까지 Electron으로 바뀝니다(ADR 0010).
const appId = app.isPackaged ? 'com.tethercat.desktop' : 'com.tethercat.desktop.development';
app.setAppUserModelId(appId);
app.enableSandbox();
declareRendererScheme();

if (app.requestSingleInstanceLock()) {
  const log = new DiagnosticLog(paths.logs);
  process.on('uncaughtExceptionMonitor', (error) => log.writeError('app.crashed', error));
  process.on('unhandledRejection', (error) => log.writeError('app.unhandled', error));
  // ESM에서 whenReady를 최상위 await로 기다리면 준비가 끝나지 않습니다.
  app
    .whenReady()
    .then(() => run(log))
    .catch((error: unknown) => {
      log.writeError('app.start_failed', error);
      dialog.showErrorBox(`${appName()}을 시작하지 못했습니다`, startFailureMessage(error));
      app.exit(1);
    });
} else {
  app.quit();
}

async function run(log: DiagnosticLog): Promise<void> {
  log.write('app.started', { version: app.getVersion(), packaged: app.isPackaged });
  const rendererUrl = devSetting('TETHERCAT_RENDERER_URL') ?? RENDERER_ORIGIN;
  serveRenderer(join(import.meta.dirname, 'renderer'));

  const assetsDir = join(import.meta.dirname, 'assets');
  if (!app.isPackaged) await writeDevShortcut(assetsDir);
  const window = new MainWindow({
    appName: appName(),
    url: `${rendererUrl}/index.html`,
    assetsDir,
    stateFile: paths.windowState,
    onClose: () => perform(() => desktop.actions.close()),
  });
  const shell = createElectronShell(appName(), window);
  /** 메뉴나 창에서 시킨 일입니다. 실패해도 앱은 계속 동작하고, 끝나면 상태를 다시 알립니다. */
  const perform = (action: () => void | Promise<void>) => {
    Promise.resolve()
      .then(action)
      .catch((error: unknown) => log.writeError('app.action_failed', error))
      .finally(() => desktop.stateChanged());
  };
  const tray = createTray({
    appName: appName(),
    assetsDir,
    actions: {
      open: (page) => window.show(page),
      openFolder: (path) => perform(() => shell.openFolder(path)),
      setPaused: (paused) => perform(() => desktop.rooms.setPaused(paused)),
      interruptAll: () => perform(() => desktop.actions.interruptAll()),
      reconnect: () => perform(() => desktop.relay.reconnect()),
      setLaunchAtLogin: (enabled) => perform(() => shell.setLaunchAtLogin(enabled)),
      openLogs: () => perform(() => shell.openFolder(log.dir)),
      checkForUpdate: () => {
        window.show('settings');
        perform(() => desktop.updates.check());
      },
      restart: () => perform(() => desktop.actions.restart()),
      quit: () => perform(() => desktop.actions.quit()),
    },
  });
  const desktop = bootstrap({
    appName: appName(),
    version: app.getVersion(),
    devTools: !app.isPackaged,
    paths,
    log,
    claudeExecutable:
      devSetting('TETHERCAT_CLAUDE_EXECUTABLE') ??
      join(process.resourcesPath, 'claude', 'claude.exe'),
    encryption: safeStorage,
    shell,
    onState: (state) => {
      tray.update(state);
      window.send(STATE_CHANNEL, state);
    },
  });
  shell.applyTheme(desktop.store.settings.get().theme);
  registerIpc(withStateUpdates(desktop), rendererUrl, log);
  stopBeforeQuit(desktop, log);

  app.on('second-instance', () => window.show());
  // 창이 없어도 트레이에서 계속 동작합니다.
  app.on('window-all-closed', () => {});
  powerMonitor.on('resume', () => {
    desktop.schedules.wake();
    desktop.relay.reconnect().catch((error: unknown) => log.writeError('relay.failed', error));
  });

  if (!process.argv.includes(HIDDEN_FLAG)) window.show();
  await desktop.start();
}

/** Windows 표시 언어에 맞춘 이름입니다. 앱이 준비된 뒤에 부릅니다. */
function appName(): string {
  return appNameFor(app.getLocale());
}

/**
 * 작업 표시줄은 창의 아이콘보다 앱 ID가 같은 시작 메뉴 바로 가기의 아이콘을 먼저 씁니다. Electron은 알림을
 * 처음 쓸 때 이 바로 가기를 자기 아이콘으로 만들므로, 먼저 만들게 한 뒤 고양이 아이콘으로 바꿉니다.
 */
async function writeDevShortcut(assetsDir: string): Promise<void> {
  Notification.isSupported();
  // 만드는 일이 끝났는지 알 방법이 없어 넉넉히 기다립니다. 재 보니 20ms쯤 걸렸습니다.
  await sleep(300);
  const programs = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
  system.writeShortcutLink(join(programs, 'Electron.lnk'), {
    target: process.execPath,
    appUserModelId: appId,
    icon: join(assetsDir, 'icon.ico'),
    iconIndex: 0,
  });
}

/** 개발 실행의 설정입니다. 설치한 앱에서는 환경 변수로 실행 파일이나 화면을 바꿀 수 없습니다. */
function devSetting(name: string): string | undefined {
  return app.isPackaged ? undefined : process.env[name];
}

function withStateUpdates({ handlers, stateChanged }: DesktopApp) {
  // 읽기만 하거나 화면이 계속 부르는 요청은 상태를 다시 알리지 않습니다.
  const { getState, devChat, ...actions } = handlers;
  return {
    getState,
    devChat,
    ...Object.fromEntries(
      Object.entries(actions).map(([method, handler]) => [
        method,
        async (input: unknown) => {
          try {
            return await handler(input);
          } finally {
            stateChanged();
          }
        },
      ]),
    ),
  };
}

/** 연결과 DB를 정리한 뒤 끝냅니다. 정리가 멈춰도 정해진 시간 뒤에는 끝냅니다. */
function stopBeforeQuit(desktop: DesktopApp, log: DiagnosticLog): void {
  let stopped = false;
  app.on('before-quit', (event) => {
    if (stopped) return;
    event.preventDefault();
    const timeout = new Promise((resolve) => {
      setTimeout(resolve, STOP_TIMEOUT_MS);
    });
    Promise.race([desktop.stop(), timeout])
      .catch((error: unknown) => log.writeError('app.stop_failed', error))
      .finally(() => {
        stopped = true;
        log.write('app.stopped');
        app.quit();
      });
  });
}

function startFailureMessage(error: unknown): string {
  if (error instanceof NewerDatabaseError) {
    return '저장된 데이터가 이 버전보다 새 버전입니다. 최신 버전을 설치해 주세요.';
  }
  if (error instanceof MigrationError) {
    return `저장된 데이터를 새 버전에 맞게 바꾸지 못했습니다. 데이터는 바꾸기 전 그대로이니 이전 버전을 다시 설치하면 이어서 쓸 수 있습니다.\n${paths.backups}`;
  }
  if (error instanceof RestoreError) {
    return `백업으로 되돌리는 일을 끝내지 못했습니다. 열려 있는 파일을 닫거나 PC를 다시 시작한 뒤 앱을 켜면 이어서 합니다.\n${paths.root}`;
  }
  return `자세한 내용은 진단 로그에 있습니다.\n${paths.logs}`;
}
