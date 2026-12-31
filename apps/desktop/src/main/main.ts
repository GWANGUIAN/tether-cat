import './language/start-language.js';
import { join } from 'node:path';
import { currentLanguage } from '@tethercat/i18n';
import { app, dialog, powerMonitor, safeStorage } from 'electron';
import { appNameFor } from '../shared/app-name.js';
import { CHAT_CHANNEL, STATE_CHANNEL } from '../shared/ipc-channels.js';
import { MigrationError, NewerDatabaseError } from './adapters/store-sqlite/database.js';
import { RestoreError } from './backup/restore-backup.js';
import { bootstrap, type DesktopApp } from './bootstrap.js';
import { DiagnosticLog } from './diagnostic-log.js';
import { registerIpc } from './ipc/register-ipc.js';
import { resolveDataPaths } from './paths.js';
import { currentPlatform } from './platform/index.js';
import { currentLook as look } from './platform/look.js';
import { createElectronShell } from './shell/electron-shell.js';
import { MainWindow } from './shell/main-window.js';
import {
  declareRendererScheme,
  RENDERER_ORIGIN,
  serveRenderer,
} from './shell/renderer-protocol.js';
import { createTray } from './shell/tray.js';
import { t } from '../messages/index.js';

const STOP_TIMEOUT_MS = 5_000;

// 아래 설정은 앱이 준비되기 전에 끝나야 합니다. 하나만 실행하는 잠금도 이 폴더를 기준으로 합니다.
const paths = resolveDataPaths(app.isPackaged);
app.setPath('userData', paths.electron);
const appId = app.isPackaged ? 'com.tethercat.desktop' : 'com.tethercat.desktop.development';
look.setAppId(appId);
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
      dialog.showErrorBox(
        t('main.couldnt-start-app-name', { appName: appName() }),
        startFailureMessage(error),
      );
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
  if (!app.isPackaged) await look.showDevIcon(assetsDir, appId);
  const window = new MainWindow({
    appName: appName(),
    url: `${rendererUrl}/index.html?lang=${currentLanguage()}`,
    assetsDir,
    look,
    stateFile: paths.windowState,
    onClose: () => perform(() => desktop.actions.close()),
    onLoad: () => desktop.chat.reset(),
  });
  const shell = createElectronShell(appName(), window, look);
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
    look,
    actions: {
      open: (page) => window.show(page && { page }),
      openFolder: (path) => perform(() => shell.openFolder(path)),
      setPaused: (paused) => perform(() => desktop.rooms.setPaused(paused)),
      interruptAll: () => perform(() => desktop.actions.interruptAll()),
      reconnect: () => perform(() => desktop.relay.reconnect()),
      setLaunchAtLogin: (enabled) => perform(() => shell.setLaunchAtLogin(enabled)),
      openLogs: () => perform(() => shell.openFolder(log.dir)),
      checkForUpdate: () => {
        window.show({ page: 'settings' });
        perform(() => desktop.updates.check());
      },
      restart: () => perform(() => desktop.actions.restart()),
      quit: () => perform(() => desktop.actions.quit()),
    },
  });
  look.installAppMenu(appName(), {
    open: (page) => window.show(page && { page }),
    quit: () => perform(() => desktop.actions.quit()),
  });
  const desktop = bootstrap({
    appName: appName(),
    version: app.getVersion(),
    platform: currentPlatform,
    isDevelopment: !app.isPackaged,
    paths,
    log,
    claudeExecutable:
      devSetting('TETHERCAT_CLAUDE_EXECUTABLE') ??
      join(process.resourcesPath, 'claude', currentPlatform.claudeFile),
    encryption: safeStorage,
    shell,
    onState: (state) => {
      tray.update(state);
      window.send(STATE_CHANNEL, state);
    },
    sendChat: (bytes) => window.send(CHAT_CHANNEL, bytes),
  });
  shell.applyTheme(desktop.store.settings.get().theme);
  registerIpc(withStateUpdates(desktop), desktop.chat.receive, rendererUrl, log);
  stopBeforeQuit(desktop, log);

  app.on('second-instance', () => window.show());
  // 맥에서 Dock의 아이콘을 눌렀을 때입니다.
  app.on('activate', () => window.show());
  powerMonitor.on('resume', () => {
    desktop.schedules.wake();
    desktop.relay.reconnect().catch((error: unknown) => log.writeError('relay.failed', error));
  });

  if (!look.startedAtLogin()) window.show();
  await currentPlatform.prepareEnvironment();
  await desktop.start();
}

function appName(): string {
  return appNameFor(currentLanguage());
}

/** 개발 실행의 설정입니다. 설치한 앱에서는 환경 변수로 실행 파일이나 화면을 바꿀 수 없습니다. */
function devSetting(name: string): string | undefined {
  return app.isPackaged ? undefined : process.env[name];
}

function withStateUpdates({ handlers, stateChanged }: DesktopApp) {
  // 읽기만 하거나 화면이 계속 부르는 요청은 상태를 다시 알리지 않습니다.
  const { getState, ...actions } = handlers;
  return {
    getState,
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

/**
 * 연결과 DB를 정리한 뒤 끝냅니다. 정리가 멈춰도 정해진 시간 뒤에는 끝냅니다. macOS는 종료를 한 번이라도
 * 미루면 로그아웃을 취소하므로, 컴퓨터를 끄는 중이면 미리 정리를 시작하고 종료 요청은 막지 않습니다.
 */
function stopBeforeQuit(desktop: DesktopApp, log: DiagnosticLog): void {
  let state: 'running' | 'stopping' | 'stopped' = 'running';
  let isShuttingDown = false;
  powerMonitor.on('shutdown', () => {
    isShuttingDown = true;
    app.quit();
  });
  app.on('before-quit', (event) => {
    if (state === 'stopped' || (state === 'stopping' && isShuttingDown)) return;
    event.preventDefault();
    if (state === 'stopping') return;
    state = 'stopping';
    const timeout = new Promise((resolve) => {
      setTimeout(resolve, STOP_TIMEOUT_MS);
    });
    Promise.race([desktop.stop(), timeout])
      .catch((error: unknown) => log.writeError('app.stop_failed', error))
      .finally(() => {
        state = 'stopped';
        log.write('app.stopped');
        app.quit();
      });
  });
  // 창이 없어도 트레이나 메뉴 막대에서 계속 동작합니다. macOS가 종료를 요청하면 Electron이 창을 닫은 뒤
  // 종료하던 것을 잊어, 정리를 마쳤으면 다시 요청합니다.
  app.on('window-all-closed', () => {
    if (state === 'stopped') app.quit();
  });
}

function startFailureMessage(error: unknown): string {
  if (error instanceof NewerDatabaseError) {
    return t('main.saved-data-is-from-newer');
  }
  if (error instanceof MigrationError) {
    return t('main.couldnt-update-saved-data', { backups: paths.backups });
  }
  if (error instanceof RestoreError) {
    return t('main.couldnt-finish-restoring-backup-close', { root: paths.root });
  }
  return t('main.see-diagnostic-log-for-details', { logs: paths.logs });
}
