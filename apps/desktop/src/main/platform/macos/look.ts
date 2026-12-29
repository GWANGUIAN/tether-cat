import { join } from 'node:path';
import { app, Menu, nativeImage, shell } from 'electron';
import { TITLE_BAR_HEIGHT } from '../../shell/window-state.js';
import type { DesktopLook } from '../desktop-look.js';
import { buildAppMenu } from './app-menu.js';

/** 창 버튼 세 개의 높이입니다. 상단바 가운데에 놓으려고 씁니다. */
const TRAFFIC_LIGHT_HEIGHT = 14;
const PRIVACY_SETTINGS =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders';

export const macosLook: DesktopLook = {
  // 키체인 항목의 이름은 앱의 이름을 따릅니다. 개발 실행이 만든 항목을 설치한 앱이 열려고 하면 macOS가
  // 맥의 암호를 묻습니다.
  setAppId: () => {
    if (!app.isPackaged) app.setName('TetherCat Development');
  },
  showDevIcon: async (assetsDir) => app.dock?.setIcon(join(assetsDir, 'icon-mac.png')),
  windowOptions: () => ({
    // 버튼은 macOS가 왼쪽에 그립니다. 오버레이를 켜야 화면이 버튼의 자리를 알 수 있습니다.
    titleBarStyle: 'hidden',
    titleBarOverlay: { height: TITLE_BAR_HEIGHT },
    trafficLightPosition: { x: 14, y: (TITLE_BAR_HEIGHT - TRAFFIC_LIGHT_HEIGHT) / 2 },
  }),
  // 버튼의 색은 macOS가 맞춥니다.
  paintButtons: () => {},
  hideWindow: (window) => {
    if (!window.isFullScreen()) {
      window.hide();
      return;
    }
    // 전체 화면인 채로 숨기면 검은 화면이 남습니다.
    window.once('leave-full-screen', () => window.hide());
    window.setFullScreen(false);
  },
  trayImage: (assetsDir, status) => {
    // 이름이 같은 `@2x` 파일도 함께 읽습니다. 한 가지 색이라 메뉴 막대의 밝기에 맞춰 바뀝니다.
    const image = nativeImage.createFromPath(join(assetsDir, `menubar-${status}.png`));
    image.setTemplateImage(true);
    return image;
  },
  opensOnTrayClick: false,
  installAppMenu: (appName, actions) => {
    const menu = buildAppMenu({ appName, actions, devTools: !app.isPackaged });
    Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
  },
  startedAtLogin: () => app.getLoginItemSettings().wasOpenedAtLogin,
  launchAtLogin: () => app.getLoginItemSettings().openAtLogin,
  setLaunchAtLogin: (enabled) => app.setLoginItemSettings({ openAtLogin: enabled }),
  relaunchArgs: () => process.argv.slice(1),
  openFolderPermissions: () => shell.openExternal(PRIVACY_SETTINGS),
  // 인증서로 서명하지 않은 앱은 스스로 바꿔 설치하지 않습니다. DMG만 열고 사용자가 바꿉니다.
  startInstaller: async (installer) => (await shell.openPath(installer)) === '',
};
