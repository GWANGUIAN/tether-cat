import { join } from 'node:path';
import {
  app,
  dialog,
  type MessageBoxOptions,
  nativeTheme,
  Notification,
  powerMonitor,
  powerSaveBlocker,
  shell,
} from 'electron';
import type { DesktopShell } from './desktop-shell.js';
import type { DesktopLook } from '../platform/desktop-look.js';
import type { MainWindow } from './main-window.js';
import { t } from '../../messages/index.js';

const backupFilters = [{ name: t('shell.tether-cat-backup'), extensions: ['tcbackup'] }];

export function createElectronShell(
  appName: string,
  mainWindow: MainWindow,
  look: DesktopLook,
): DesktopShell {
  let keepAwakeId: number | undefined;
  let isLocked = false;
  powerMonitor.on('lock-screen', () => (isLocked = true));
  powerMonitor.on('unlock-screen', () => (isLocked = false));
  /** 참조가 없으면 메모리에서 지워져 눌러도 반응하지 않습니다. */
  const shown = new Set<Notification>();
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
        title: t('shell.choose-folder-to-add', { appName }),
        // 맥의 선택 창은 제목 대신 이 글을 보입니다.
        message: t('shell.choose-folder-to-add', { appName }),
        buttonLabel: t('shell.add-this-folder'),
        properties: ['openDirectory' as const],
      };
      const window = mainWindow.current;
      const { filePaths } = await (window
        ? dialog.showOpenDialog(window, options)
        : dialog.showOpenDialog(options));
      return filePaths[0];
    },
    pickBackupTarget: async (defaultPath) => {
      const options = {
        title: t('shell.where-to-save-backup'),
        defaultPath,
        filters: backupFilters,
      };
      const window = mainWindow.current;
      const { canceled, filePath } = await (window
        ? dialog.showSaveDialog(window, options)
        : dialog.showSaveDialog(options));
      return canceled || filePath === '' ? undefined : filePath;
    },
    pickSaveTarget: async (defaultName) => {
      const options = {
        title: t('shell.where-to-save'),
        defaultPath: join(app.getPath('downloads'), defaultName),
      };
      const window = mainWindow.current;
      const { canceled, filePath } = await (window
        ? dialog.showSaveDialog(window, options)
        : dialog.showSaveDialog(options));
      return canceled || filePath === '' ? undefined : filePath;
    },
    pickBackup: async () => {
      const options = {
        title: t('shell.choose-backup-to-restore'),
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
    revealFile: (path) => shell.showItemInFolder(path),
    openFolderPermissions: () => look.openFolderPermissions(),
    openUrl: async (url) => {
      // 다른 프로그램을 실행하는 주소를 열지 않습니다.
      if (!/^https?:$/.test(new URL(url).protocol)) throw new Error('unexpected url');
      await shell.openExternal(url);
    },
    isScreenLocked: () => isLocked,
    applyTheme: (theme) => {
      nativeTheme.themeSource = theme;
    },
    // 개발 실행에서 등록하면 앱이 아니라 빈 Electron이 켜집니다.
    launchAtLogin: () => (app.isPackaged ? look.launchAtLogin() : null),
    setLaunchAtLogin: (enabled) => {
      if (app.isPackaged) look.setLaunchAtLogin(enabled);
    },
    confirm: async ({ title, detail, actionLabel }) => {
      const buttons = [actionLabel, t('shell.cancel')];
      const options = { message: title, detail, buttons, defaultId: 1, cancelId: 1 };
      return (await ask({ type: 'warning', ...options })) === 0;
    },
    chooseCloseAction: async () => {
      const response = await ask({
        type: 'question',
        message: t('shell.what-should-happen'),
        detail: t('shell.if-you-keep'),
        buttons: [t('shell.keep-running-in-tray'), t('shell.quit-completely'), t('shell.cancel')],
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
    isWindowFocused: () => mainWindow.current?.isFocused() ?? false,
    notify: ({ title, body, opens }) => {
      const notification = new Notification({ title, body });
      const forget = () => shown.delete(notification);
      notification.on('click', () => {
        forget();
        mainWindow.show(opens);
      });
      notification.on('close', forget);
      shown.add(notification);
      notification.show();
      return () => {
        if (forget()) notification.close();
      };
    },
    notifyHidden: () =>
      new Notification({
        title: t('shell.app-name-is-still-running', { appName }),
        body: t('shell.it-stays-connected'),
      }).show(),
    quit: () => app.quit(),
    restart: () => {
      // 트레이에서만 켜진 채로 다시 시작해도 창이 떠야 다시 켜진 것을 알 수 있습니다.
      app.relaunch({ args: look.relaunchArgs() });
      app.quit();
    },
    installUpdate: (installer) => {
      // 개발 실행에서 설치하면 이 PC에 설치한 앱을 바꿉니다.
      if (!app.isPackaged) return;
      // 연결과 DB를 정리한 뒤에 실행합니다. 앱이 켜져 있으면 바꿀 수 없습니다.
      app.once('will-quit', (event) => {
        event.preventDefault();
        void look.startInstaller(installer).then((started) => {
          // 백신 등이 막아 열지 못하면 지금 버전을 다시 켭니다.
          if (!started) app.relaunch();
          app.exit();
        });
      });
      app.quit();
    },
  };
}
