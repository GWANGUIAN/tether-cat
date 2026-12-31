import { useRoomList } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/protocol';
import { Dialog, DialogContent, EmptyState } from '@tethercat/ui';
import type { RoomDialogView } from './room-menu.js';
import { RoomRows } from './room-rows.js';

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
      <DialogContent title={tr('보관함', 'Archive')} closeLabel={tr('닫기', 'Close')}>
        {archived.length === 0 ? (
          <EmptyState title={tr('보관한 채팅이 없어요', 'No archived chats')} />
        ) : (
          <RoomRows
            client={client}
            label={tr('보관한 채팅', 'Archived chats')}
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
