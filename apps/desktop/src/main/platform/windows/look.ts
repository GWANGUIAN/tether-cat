import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { app, nativeImage, nativeTheme, Notification, shell } from 'electron';
import { TITLE_BAR_HEIGHT } from '../../shell/window-state.js';
import type { DesktopLook } from '../desktop-look.js';

/** Windows가 로그인할 때 켰다는 표시입니다. 창을 띄우지 않고 트레이에만 둡니다. */
const HIDDEN_FLAG = '--hidden';
const loginItem = { args: [HIDDEN_FLAG] };

/** Windows가 그리는 버튼의 색입니다. 상단바의 `surface`, 글자의 `text`, `text-muted` 토큰과 맞춥니다. */
const buttonColors = {
  light: { color: '#f8fafc', active: '#1e293b', inactive: '#94a3b8' },
  dark: { color: '#1e293b', active: '#f1f5f9', inactive: '#64748b' },
};

function colorsOf(isActive: boolean): { color: string; symbolColor: string } {
  const { color, active, inactive } =
    buttonColors[nativeTheme.shouldUseDarkColors ? 'dark' : 'light'];
  return { color, symbolColor: isActive ? active : inactive };
}

export const windowsLook: DesktopLook = {
  // 개발 실행이 설치한 앱과 같은 ID를 쓰면 알림을 띄울 때 Electron이 만드는 바로 가기 때문에 설치한 앱의
  // 작업 표시줄 아이콘까지 Electron으로 바뀝니다(ADR 0010).
  setAppId: (appId) => app.setAppUserModelId(appId),
  /**
   * 작업 표시줄은 창의 아이콘보다 앱 ID가 같은 시작 메뉴 바로 가기의 아이콘을 먼저 씁니다. Electron은
   * 알림을 처음 쓸 때 이 바로 가기를 자기 아이콘으로 만들므로, 먼저 만들게 한 뒤 고양이 아이콘으로 바꿉니다.
   */
  showDevIcon: async (assetsDir, appId) => {
    Notification.isSupported();
    // 만드는 일이 끝났는지 알 방법이 없어 넉넉히 기다립니다. 재 보니 20ms쯤 걸렸습니다.
    await sleep(300);
    const programs = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
    shell.writeShortcutLink(join(programs, 'Electron.lnk'), {
      target: process.execPath,
      appUserModelId: appId,
      icon: join(assetsDir, 'icon.ico'),
      iconIndex: 0,
    });
  },
  windowOptions: (assetsDir) => ({
    icon: join(assetsDir, 'icon.ico'),
    // 최소화, 최대화, 닫기는 Windows가 그려야 창 맞춤 메뉴가 나옵니다.
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...colorsOf(true), height: TITLE_BAR_HEIGHT },
  }),
  paintButtons: (window) => window.setTitleBarOverlay(colorsOf(window.isFocused())),
  hideWindow: (window) => window.hide(),
  trayImage: (assetsDir, status) => {
    const image = nativeImage.createEmpty();
    // 화면 배율마다 맞는 크기를 넣어 흐려지지 않게 합니다.
    for (const [size, scaleFactor] of [
      [16, 1],
      [20, 1.25],
      [24, 1.5],
      [32, 2],
      [48, 3],
    ] as const) {
      const file = join(assetsDir, `${status}-${String(size)}.png`);
      const dataURL = nativeImage.createFromPath(file).toDataURL();
      image.addRepresentation({ scaleFactor, width: size, height: size, dataURL });
    }
    return image;
  },
  opensOnTrayClick: true,
  installAppMenu: () => {},
  startedAtLogin: () => process.argv.includes(HIDDEN_FLAG),
  launchAtLogin: () => app.getLoginItemSettings(loginItem).openAtLogin,
  setLaunchAtLogin: (enabled) => app.setLoginItemSettings({ ...loginItem, openAtLogin: enabled }),
  relaunchArgs: () => process.argv.slice(1).filter((arg) => arg !== HIDDEN_FLAG),
  openFolderPermissions: async () => {},
  startInstaller: runInstaller,
};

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
