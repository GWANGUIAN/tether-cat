import { tr } from '@tethercat/protocol';
import { Menu, type WebContents } from 'electron';

/** 입력란과 고른 글에서 오른쪽 버튼을 누르면 여는 메뉴입니다. 화면이 자기 메뉴를 연 곳에서는 열지 않습니다. */
export function installEditMenu(contents: WebContents): void {
  contents.on('context-menu', (_event, { isEditable, editFlags, selectionText }) => {
    if (!isEditable && selectionText.trim() === '') return;
    const copy = { role: 'copy', label: tr('복사', 'Copy'), enabled: editFlags.canCopy } as const;
    const menu = Menu.buildFromTemplate(
      isEditable
        ? [
            { role: 'undo', label: tr('실행 취소', 'Undo'), enabled: editFlags.canUndo },
            { type: 'separator' },
            { role: 'cut', label: tr('잘라내기', 'Cut'), enabled: editFlags.canCut },
            copy,
            { role: 'paste', label: tr('붙여넣기', 'Paste'), enabled: editFlags.canPaste },
            { type: 'separator' },
            {
              role: 'selectAll',
              label: tr('모두 선택', 'Select all'),
              enabled: editFlags.canSelectAll,
            },
          ]
        : [copy],
    );
    menu.popup();
  });
}
