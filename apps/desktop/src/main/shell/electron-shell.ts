import { app, type BrowserWindow, dialog, nativeTheme, shell } from 'electron';
import type { DesktopShell } from './desktop-shell.js';

/** Windows가 로그인할 때 켰다는 표시입니다. 창을 띄우지 않고 트레이에만 둡니다. */
export const HIDDEN_FLAG = '--hidden';

export function createElectronShell(getWindow: () => BrowserWindow | undefined): DesktopShell {
  const loginItem = { args: [HIDDEN_FLAG] };
  return {
    pickFolder: async () => {
      const options = {
        title: 'TetherCat에 추가할 폴더 선택',
        buttonLabel: '이 폴더 추가',
        properties: ['openDirectory' as const],
      };
      const window = getWindow();
      const { filePaths } = await (window
        ? dialog.showOpenDialog(window, options)
        : dialog.showOpenDialog(options));
      return filePaths[0];
    },
    openFolder: async (path) => {
      const error = await shell.openPath(path);
      if (error) throw new Error('openPath failed');
    },
    applyTheme: (theme) => {
      nativeTheme.themeSource = theme;
    },
    // 개발 실행에서 등록하면 앱이 아니라 빈 Electron이 켜집니다.
    launchAtLogin: () => (app.isPackaged ? app.getLoginItemSettings(loginItem).openAtLogin : null),
    setLaunchAtLogin: (enabled) => {
      if (app.isPackaged) app.setLoginItemSettings({ ...loginItem, openAtLogin: enabled });
    },
  };
}
