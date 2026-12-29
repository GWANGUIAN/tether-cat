import { Menu, type WebContents } from 'electron';

/** 입력란과 고른 글에서 오른쪽 버튼을 누르면 여는 메뉴입니다. 화면이 자기 메뉴를 연 곳에서는 열지 않습니다. */
export function installEditMenu(contents: WebContents): void {
  contents.on('context-menu', (_event, { isEditable, editFlags, selectionText }) => {
    if (!isEditable && selectionText.trim() === '') return;
    const copy = { role: 'copy', label: '복사', enabled: editFlags.canCopy } as const;
    const menu = Menu.buildFromTemplate(
      isEditable
        ? [
            { role: 'undo', label: '실행 취소', enabled: editFlags.canUndo },
            { type: 'separator' },
            { role: 'cut', label: '잘라내기', enabled: editFlags.canCut },
            copy,
            { role: 'paste', label: '붙여넣기', enabled: editFlags.canPaste },
            { type: 'separator' },
            { role: 'selectAll', label: '모두 선택', enabled: editFlags.canSelectAll },
          ]
        : [copy],
    );
    menu.popup();
  });
}
