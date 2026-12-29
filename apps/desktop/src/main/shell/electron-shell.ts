import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  app,
  dialog,
  type MessageBoxOptions,
  nativeTheme,
  Notification,
  powerSaveBlocker,
  shell,
} from 'electron';
import type { DesktopShell } from './desktop-shell.js';
import type { MainWindow } from './main-window.js';

/** Windows가 로그인할 때 켰다는 표시입니다. 창을 띄우지 않고 트레이에만 둡니다. */
export const HIDDEN_FLAG = '--hidden';

const backupFilters = [{ name: '테더캣 백업', extensions: ['tcbackup'] }];

export function createElectronShell(appName: string, mainWindow: MainWindow): DesktopShell {
  const loginItem = { args: [HIDDEN_FLAG] };
  let keepAwakeId: number | undefined;
  /** 창이 보이면 그 위에, 트레이에만 있으면 따로 띄웁니다. */
  const ask = async (options: MessageBoxOptions): Promise<number> => {
    const window = mainWindow.current;
    const settings = { title: appName, noLink: true, ...options };
    const { response } = await (window?.isVisible()
      ? dialog.showMessageBox(window, settings)
      : dialog.showMessageBox(settings));
    return response;
  };

  return {
    pickFolder: async () => {
      const options = {
        title: `${appName}에 추가할 폴더 선택`,
        buttonLabel: '이 폴더 추가',
        properties: ['openDirectory' as const],
      };
      const window = mainWindow.current;
      const { filePaths } = await (window
        ? dialog.showOpenDialog(window, options)
        : dialog.showOpenDialog(options));
      return filePaths[0];
    },
    pickBackupTarget: async (defaultPath) => {
      const options = { title: '백업을 저장할 곳', defaultPath, filters: backupFilters };
      const window = mainWindow.current;
      const { canceled, filePath } = await (window
        ? dialog.showSaveDialog(window, options)
        : dialog.showSaveDialog(options));
      return canceled || filePath === '' ? undefined : filePath;
    },
    pickBackup: async () => {
      const options = {
        title: '되돌릴 백업 선택',
        filters: backupFilters,
        properties: ['openFile' as const],
      };
      const window = mainWindow.current;
      const { filePaths } = await (window
        ? dialog.showOpenDialog(window, options)
        : dialog.showOpenDialog(options));
      return filePaths[0];
    },
    openFolder: async (path) => {
      const error = await shell.openPath(path);
      if (error) throw new Error('openPath failed');
    },
    openUrl: async (url) => {
      // 다른 프로그램을 실행하는 주소를 열지 않습니다.
      if (!/^https?:$/.test(new URL(url).protocol)) throw new Error('unexpected url');
      await shell.openExternal(url);
    },
    applyTheme: (theme) => {
      nativeTheme.themeSource = theme;
    },
    // 개발 실행에서 등록하면 앱이 아니라 빈 Electron이 켜집니다.
    launchAtLogin: () => (app.isPackaged ? app.getLoginItemSettings(loginItem).openAtLogin : null),
    setLaunchAtLogin: (enabled) => {
      if (app.isPackaged) app.setLoginItemSettings({ ...loginItem, openAtLogin: enabled });
    },
    confirm: async ({ title, detail, actionLabel }) => {
      const buttons = [actionLabel, '취소'];
      const options = { message: title, detail, buttons, defaultId: 1, cancelId: 1 };
      return (await ask({ type: 'warning', ...options })) === 0;
    },
    chooseCloseAction: async () => {
      const response = await ask({
        type: 'question',
        message: '창을 닫으면 어떻게 할까요?',
        detail:
          '트레이에 두면 폰에서 계속 이 PC를 쓸 수 있습니다. 완전히 종료하면 다시 켤 때까지 폰에서 쓸 수 없습니다.\n고른 대로 기억하며, 설정에서 바꿀 수 있습니다.',
        buttons: ['트레이에서 계속 실행', '완전히 종료', '취소'],
        defaultId: 0,
        cancelId: 2,
      });
      return (['tray', 'quit'] as const)[response];
    },
    setKeepAwake: (enabled) => {
      if (enabled) keepAwakeId ??= powerSaveBlocker.start('prevent-app-suspension');
      else if (keepAwakeId !== undefined) {
        powerSaveBlocker.stop(keepAwakeId);
        keepAwakeId = undefined;
      }
    },
    hideWindow: () => mainWindow.hide(),
    notifyHidden: () =>
      new Notification({
        title: `${appName}은 계속 실행 중이에요`,
        body: '창이 없어도 폰과 연결을 유지해요. 끝내려면 트레이 아이콘을 오른쪽 클릭하고 종료를 누르세요.',
      }).show(),
    quit: () => app.quit(),
    restart: () => {
      // 트레이에서만 켜진 채로 다시 시작해도 창이 떠야 다시 켜진 것을 알 수 있습니다.
      app.relaunch({ args: process.argv.slice(1).filter((arg) => arg !== HIDDEN_FLAG) });
      app.quit();
    },
    installUpdate: (installer) => {
      // 개발 실행에서 설치하면 이 PC에 설치한 앱을 바꿉니다.
      if (!app.isPackaged) return;
      // 연결과 DB를 정리한 뒤에 실행합니다. 설치 파일은 이 앱이 끝날 때까지 기다립니다.
      app.once('will-quit', (event) => {
        event.preventDefault();
        void runInstaller(installer).then((started) => {
          // 백신 등이 막아 설치하지 못하면 지금 버전을 다시 켭니다.
          if (!started) app.relaunch();
          app.exit();
        });
      });
      app.quit();
    },
  };
}

/** 화면 없이 설치하고 새 버전을 켭니다. 실행하지 못하면 `false`입니다. */
async function runInstaller(installer: string): Promise<boolean> {
  const child = spawn(installer, ['--updated', '/S', '--force-run'], {
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
  try {
    await once(child, 'spawn');
    return true;
  } catch {
    // 이 앱의 정리가 이미 끝나 다시 켜는 것으로 알립니다.
    return false;
  }
}
