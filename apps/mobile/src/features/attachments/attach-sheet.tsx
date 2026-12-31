import { CameraIcon, FileIcon, ImageIcon, NotePencilIcon } from '@phosphor-icons/react';
import { List, ListItem, Sheet, SheetContent } from '@tethercat/ui';
import { useBack } from '../../lib/back-stack.js';
import { type FileSource, pickFiles } from './pick-files.js';
import { t } from '../../messages/index.js';

const sources = [
  { id: 'camera', title: t('attachments.take-photo'), Icon: CameraIcon },
  { id: 'photos', title: t('attachments.choose-photos'), Icon: ImageIcon },
  { id: 'files', title: t('attachments.choose-files'), Icon: FileIcon },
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
      <SheetContent title={t('attachments.attach')} closeLabel={t('attachments.close')}>
        <List aria-label={t('attachments.attach-from')}>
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
            title={t('attachments.saved-requests')}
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
