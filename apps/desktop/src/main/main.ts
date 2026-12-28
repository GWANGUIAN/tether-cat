import { join } from 'node:path';
import { app, dialog, Notification, powerMonitor, safeStorage } from 'electron';
import { STATE_CHANNEL } from '../shared/ipc-channels.js';
import { NewerDatabaseError } from './adapters/store-sqlite/database.js';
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
app.setAppUserModelId('com.tethercat.desktop');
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
      dialog.showErrorBox('TetherCat을 시작하지 못했습니다', startFailureMessage(error));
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
  const window = new MainWindow({
    url: `${rendererUrl}/index.html`,
    assetsDir,
    onHide: () => announceTray(desktop),
  });
  const shell = createElectronShell(() => window.current);
  const tray = createTray(assetsDir, () => window.show());
  const desktop = bootstrap({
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
    desktop.relay.reconnect().catch((error: unknown) => log.writeError('relay.failed', error));
  });

  if (!process.argv.includes(HIDDEN_FLAG)) window.show();
  await desktop.start();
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

function announceTray({ store }: DesktopApp): void {
  if (store.settings.get().trayNoticeShown) return;
  store.settings.update({ trayNoticeShown: true });
  new Notification({
    title: 'TetherCat은 계속 실행 중이에요',
    body: '창을 닫아도 폰과 연결을 유지해요. 끝내려면 트레이 아이콘을 오른쪽 클릭하고 종료를 누르세요.',
  }).show();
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
  return error instanceof NewerDatabaseError
    ? '저장된 데이터가 이 버전보다 새 버전입니다. 최신 버전의 TetherCat을 설치해 주세요.'
    : `자세한 내용은 진단 로그에 있습니다.\n${paths.logs}`;
}
