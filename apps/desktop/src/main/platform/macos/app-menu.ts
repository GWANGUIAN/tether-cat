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
        { role: 'about', label: `${appName}에 관하여` },
        separator,
        { label: '설정…', accelerator: 'Cmd+,', click: () => actions.open('settings') },
        separator,
        { role: 'services', label: '서비스' },
        separator,
        { role: 'hide', label: `${appName} 가리기` },
        { role: 'hideOthers', label: '기타 가리기' },
        { role: 'unhide', label: '모두 보기' },
        separator,
        { label: `${appName} 종료`, accelerator: 'Cmd+Q', click: () => actions.quit() },
      ],
    },
    {
      label: '편집',
      submenu: [
        { role: 'undo', label: '실행 취소' },
        { role: 'redo', label: '실행 복귀' },
        separator,
        { role: 'cut', label: '오려두기' },
        { role: 'copy', label: '복사하기' },
        { role: 'paste', label: '붙여넣기' },
        { role: 'delete', label: '삭제' },
        { role: 'selectAll', label: '전체 선택' },
      ],
    },
    {
      label: '보기',
      submenu: [
        ...(devTools
          ? [
              { role: 'reload', label: '새로 고침' } as const,
              { role: 'toggleDevTools', label: '개발자 도구' } as const,
              separator,
            ]
          : []),
        { role: 'togglefullscreen', label: '전체 화면' },
      ],
    },
    {
      role: 'windowMenu',
      label: '윈도우',
      submenu: [
        { role: 'close', label: '닫기' },
        { role: 'minimize', label: '최소화' },
        { role: 'zoom', label: '확대/축소' },
        separator,
        { label: `${appName} 열기`, accelerator: 'Cmd+0', click: () => actions.open() },
        { role: 'front', label: '모두 앞으로 가져오기' },
      ],
    },
  ];
}
