import { ArchiveIcon, PlusIcon } from '@phosphor-icons/react';
import { type RoomEntry, useRoomList } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { Button, EmptyState, List, ListItem, Mascot, Skeleton } from '@tethercat/ui';
import { memo, useState } from 'react';
import { RoomActionsSheet } from './room-actions-sheet.js';
import { RoomSection } from './room-section.js';
import { t } from '../../messages/index.js';

export interface RoomsPageProps {
  client: SyncClient;
  onOpen: (roomId: string) => void;
  onNewChat: () => void;
  onOpenArchive: () => void;
}

export const RoomsPage = memo(function RoomsPage({
  client,
  onOpen,
  onNewChat,
  onOpenArchive,
}: RoomsPageProps) {
  const [menuRoomId, setMenuRoomId] = useState<string>();
  const { snapshot, active, recent, archived } = useRoomList(client);
  const sectionOf = (name: string, entries: readonly RoomEntry[]) => (
    <RoomSection name={name} entries={entries} onOpen={onOpen} onMenu={setMenuRoomId} />
  );

  return (
    <div className="flex min-h-full flex-col gap-4">
      {active.length > 0 && sectionOf(t('rooms.in-progress'), active)}
      {recent.length > 0 && sectionOf(active.length > 0 ? t('rooms.recent') : '', recent)}
      {active.length + recent.length === 0 && (snapshot ? <NoRooms /> : <LoadingRooms />)}
      {archived.length > 0 && (
        <List>
          <ListItem
            title={t('rooms.archive-folder')}
            meta={archived.length}
            leading={<ArchiveIcon aria-hidden className="size-6" />}
            chevron
            onSelect={onOpenArchive}
          />
        </List>
      )}
      <div className="pointer-events-none sticky bottom-0 z-2 mt-auto flex justify-end pt-2">
        <Button
          size="lg"
          icon={<PlusIcon weight="bold" />}
          className="pointer-events-auto shadow-float"
          onClick={onNewChat}
        >
          {t('rooms.new-chat')}
        </Button>
      </div>
      <RoomActionsSheet
        client={client}
        room={snapshot?.rooms.find(({ id }) => id === menuRoomId)}
        onClose={() => setMenuRoomId(undefined)}
      />
    </div>
  );
});

function NoRooms() {
  return (
    <EmptyState
      image={<Mascot pose="empty-chat" size={140} />}
      title={t('rooms.no-chats-yet')}
      description={t('rooms.tap-new-chat-and-give')}
    />
  );
}

/** 처음 연결해 받은 목록이 아직 없을 때만 보입니다. */
function LoadingRooms() {
  return (
    <div className="flex flex-col gap-3">
      <output className="sr-only">{t('rooms.loading-chats')}</output>
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} className="h-18 rounded-card" />
      ))}
    </div>
  );
}
