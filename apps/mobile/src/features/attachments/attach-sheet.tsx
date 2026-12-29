import { CameraIcon, FileIcon, ImageIcon, NotePencilIcon } from '@phosphor-icons/react';
import { List, ListItem, Sheet, SheetContent } from '@tethercat/ui';
import { useBack } from '../../lib/back-stack.js';
import { type FileSource, pickFiles } from './pick-files.js';

const sources = [
  { id: 'camera', title: '사진 찍기', Icon: CameraIcon },
  { id: 'photos', title: '사진 고르기', Icon: ImageIcon },
  { id: 'files', title: '파일 고르기', Icon: FileIcon },
] as const satisfies readonly { id: FileSource; title: string; Icon: unknown }[];

export interface AttachSheetProps {
  open: boolean;
  onClose: () => void;
  onPick: (files: File[]) => void;
  /** 저장해 둔 지시를 고르는 화면을 엽니다. */
  onPickTemplate: () => void;
}

/** 무엇을 넣을지 고릅니다. */
export function AttachSheet({ open, onClose, onPick, onPickTemplate }: AttachSheetProps) {
  useBack(open, onClose);
  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent title="첨부하기" closeLabel="닫기">
        <List aria-label="첨부할 곳">
          {sources.map(({ id, title, Icon }) => (
            <ListItem
              key={id}
              title={title}
              leading={<Icon aria-hidden className="size-6" />}
              onSelect={() => {
                pickFiles(id, onPick);
                onClose();
              }}
            />
          ))}
          <ListItem
            title="자주 쓰는 지시"
            leading={<NotePencilIcon aria-hidden className="size-6" />}
            onSelect={() => {
              onClose();
              onPickTemplate();
            }}
          />
        </List>
      </SheetContent>
    </Sheet>
  );
}
