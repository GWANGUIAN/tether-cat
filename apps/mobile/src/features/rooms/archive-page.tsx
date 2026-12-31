import { ArrowLeftIcon } from '@phosphor-icons/react';
import { useRoomList } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/protocol';
import { EmptyState, IconButton } from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { RoomActionsSheet } from './room-actions-sheet.js';
import { RoomSection } from './room-section.js';

export interface ArchivePageProps {
  client: SyncClient;
  onOpen: (roomId: string) => void;
  onClose: () => void;
}

/** 보관한 채팅입니다. 길게 눌러 꺼내거나 삭제합니다. */
export function ArchivePage({ client, onOpen, onClose }: ArchivePageProps) {
  const [menuRoomId, setMenuRoomId] = useState<string>();
  const { snapshot, archived } = useRoomList(client);
  useBack(true, onClose);

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-1 px-2 py-2">
        <IconButton
          label={tr('보관함 닫기', 'Close archive')}
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={onClose}
        />
        <h1 className="text-title font-bold">{tr('보관함', 'Archive')}</h1>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {archived.length > 0 ? (
          <RoomSection name="" entries={archived} onOpen={onOpen} onMenu={setMenuRoomId} />
        ) : (
          <EmptyState title={tr('보관한 채팅이 없어요', 'No archived chats')} />
        )}
      </div>
      <RoomActionsSheet
        client={client}
        room={snapshot?.rooms.find(({ id }) => id === menuRoomId)}
        onClose={() => setMenuRoomId(undefined)}
      />
    </div>
  );
}
