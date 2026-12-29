import { Menu, type NativeImage, Tray } from 'electron';
import type { AppState } from '../../shared/app-state.js';
import { connectionSummary } from '../../shared/connection-summary.js';
import type { DesktopLook } from '../platform/desktop-look.js';
import { buildTrayMenu, type TrayActions, type TrayStatus, trayStatus } from './tray-menu.js';

export interface TrayOptions {
  appName: string;
  assetsDir: string;
  look: DesktopLook;
  actions: TrayActions;
}

export function createTray({ appName, assetsDir, look, actions }: TrayOptions) {
  const images = new Map<TrayStatus, NativeImage>();
  const imageOf = (status: TrayStatus) => {
    const image = images.get(status) ?? look.trayImage(assetsDir, status);
    images.set(status, image);
    return image;
  };

  const tray = new Tray(imageOf('normal'));
  let shownStatus: TrayStatus = 'normal';
  let shownMenu = '';
  const showMenu = (state?: AppState) => {
    const template = buildTrayMenu(state, { appName, actions });
    // 열어 둔 메뉴가 사라지지 않도록 보이는 것이 바뀔 때만 다시 만듭니다.
    const key = JSON.stringify(template);
    if (key === shownMenu) return;
    shownMenu = key;
    const menu = Menu.buildFromTemplate(template);
    // 체크 항목은 누르는 순간 바뀝니다. 실제로 바뀌지 않았으면 다음 상태로 되돌립니다.
    menu.on('menu-will-close', () => {
      shownMenu = '';
    });
    tray.setContextMenu(menu);
  };
  tray.setToolTip(appName);
  showMenu();
  if (look.opensOnTrayClick) tray.on('click', () => actions.open());

  return {
    update: (state: AppState) => {
      const status = trayStatus(state);
      if (status !== shownStatus) {
        shownStatus = status;
        tray.setImage(imageOf(status));
      }
      tray.setToolTip(`${appName} - ${connectionSummary(state).text}`);
      showMenu(state);
    },
  };
}
