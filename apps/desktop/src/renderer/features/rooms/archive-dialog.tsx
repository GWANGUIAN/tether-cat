import { useRoomList } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { Dialog, DialogContent, EmptyState } from '@tethercat/ui';
import type { RoomDialogView } from './room-menu.js';
import { RoomRows } from './room-rows.js';
import { t } from '../../../messages/index.js';

export interface ArchiveDialogProps {
  client: SyncClient;
  isOpen: boolean;
  selectedId: string | undefined;
  onOpen: (roomId: string) => void;
  onOpenDialog: (roomId: string, view: RoomDialogView) => void;
  onClose: () => void;
}

/** 보관한 채팅입니다. 메뉴에서 꺼내거나 삭제합니다. */
export function ArchiveDialog({
  client,
  isOpen,
  selectedId,
  onOpen,
  onOpenDialog,
  onClose,
}: ArchiveDialogProps) {
  const { archived } = useRoomList(client);
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={t('rooms.archive-folder')} closeLabel={t('rooms.close')}>
        {archived.length === 0 ? (
          <EmptyState title={t('rooms.no-archived-chats')} />
        ) : (
          <RoomRows
            client={client}
            label={t('rooms.archived-chats')}
            entries={archived}
            selectedId={selectedId}
            onOpenDialog={onOpenDialog}
            onOpen={(id) => {
              onClose();
              onOpen(id);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
