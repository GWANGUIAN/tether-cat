import type { MenuItemConstructorOptions } from 'electron';
import type { AppMenuActions } from '../desktop-look.js';
import { t } from '../../../messages/index.js';

export interface AppMenuOptions {
  appName: string;
  actions: AppMenuActions;
  devTools: boolean;
}

/**
 * 화면 위의 메뉴 막대입니다. 편집 메뉴가 없으면 ⌘C, ⌘V가 동작하지 않습니다. 종료는 하던 작업이 있으면
 * 먼저 묻도록 앱의 종료를 부릅니다.
 */
export function buildAppMenu({
  appName,
  actions,
  devTools,
}: AppMenuOptions): MenuItemConstructorOptions[] {
  const separator = { type: 'separator' } as const;
  return [
    {
      label: appName,
      submenu: [
        { role: 'about', label: t('platform.about-app-name', { appName }) },
        separator,
        {
          label: t('platform.settings'),
          accelerator: 'Cmd+,',
          click: () => actions.open('settings'),
        },
        separator,
        { role: 'services', label: t('platform.services') },
        separator,
        { role: 'hide', label: t('platform.hide-app-name', { appName }) },
        { role: 'hideOthers', label: t('platform.hide-others') },
        { role: 'unhide', label: t('platform.show-all') },
        separator,
        {
          label: t('platform.quit-app-name', { appName }),
          accelerator: 'Cmd+Q',
          click: () => actions.quit(),
        },
      ],
    },
    {
      label: t('platform.edit'),
      submenu: [
        { role: 'undo', label: t('platform.undo') },
        { role: 'redo', label: t('platform.redo') },
        separator,
        { role: 'cut', label: t('platform.cut') },
        { role: 'copy', label: t('platform.copy') },
        { role: 'paste', label: t('platform.paste') },
        { role: 'delete', label: t('platform.delete') },
        { role: 'selectAll', label: t('platform.select-all') },
      ],
    },
    {
      label: t('platform.view'),
      submenu: [
        ...(devTools
          ? [
              { role: 'reload', label: t('platform.reload') } as const,
              { role: 'toggleDevTools', label: t('platform.developer-tools') } as const,
              separator,
            ]
          : []),
        { role: 'togglefullscreen', label: t('platform.full-screen') },
      ],
    },
    {
      role: 'windowMenu',
      label: t('platform.window'),
      submenu: [
        { role: 'close', label: t('platform.close') },
        { role: 'minimize', label: t('platform.minimize') },
        { role: 'zoom', label: t('platform.zoom') },
        separator,
        {
          label: t('platform.open-app-name', { appName }),
          accelerator: 'Cmd+0',
          click: () => actions.open(),
        },
        { role: 'front', label: t('platform.bring-all-to-front') },
      ],
    },
  ];
}
