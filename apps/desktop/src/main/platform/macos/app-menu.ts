import { tr } from '@tethercat/protocol';
import type { MenuItemConstructorOptions } from 'electron';
import type { AppMenuActions } from '../desktop-look.js';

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
        { role: 'about', label: tr(`${appName}에 관하여`, `About ${appName}`) },
        separator,
        {
          label: tr('설정…', 'Settings…'),
          accelerator: 'Cmd+,',
          click: () => actions.open('settings'),
        },
        separator,
        { role: 'services', label: tr('서비스', 'Services') },
        separator,
        { role: 'hide', label: tr(`${appName} 가리기`, `Hide ${appName}`) },
        { role: 'hideOthers', label: tr('기타 가리기', 'Hide Others') },
        { role: 'unhide', label: tr('모두 보기', 'Show All') },
        separator,
        {
          label: tr(`${appName} 종료`, `Quit ${appName}`),
          accelerator: 'Cmd+Q',
          click: () => actions.quit(),
        },
      ],
    },
    {
      label: tr('편집', 'Edit'),
      submenu: [
        { role: 'undo', label: tr('실행 취소', 'Undo') },
        { role: 'redo', label: tr('실행 복귀', 'Redo') },
        separator,
        { role: 'cut', label: tr('오려두기', 'Cut') },
        { role: 'copy', label: tr('복사하기', 'Copy') },
        { role: 'paste', label: tr('붙여넣기', 'Paste') },
        { role: 'delete', label: tr('삭제', 'Delete') },
        { role: 'selectAll', label: tr('전체 선택', 'Select All') },
      ],
    },
    {
      label: tr('보기', 'View'),
      submenu: [
        ...(devTools
          ? [
              { role: 'reload', label: tr('새로 고침', 'Reload') } as const,
              { role: 'toggleDevTools', label: tr('개발자 도구', 'Developer Tools') } as const,
              separator,
            ]
          : []),
        { role: 'togglefullscreen', label: tr('전체 화면', 'Full Screen') },
      ],
    },
    {
      role: 'windowMenu',
      label: tr('윈도우', 'Window'),
      submenu: [
        { role: 'close', label: tr('닫기', 'Close') },
        { role: 'minimize', label: tr('최소화', 'Minimize') },
        { role: 'zoom', label: tr('확대/축소', 'Zoom') },
        separator,
        {
          label: tr(`${appName} 열기`, `Open ${appName}`),
          accelerator: 'Cmd+0',
          click: () => actions.open(),
        },
        { role: 'front', label: tr('모두 앞으로 가져오기', 'Bring All to Front') },
      ],
    },
  ];
}
