import { ArchiveIcon, PlusIcon } from '@phosphor-icons/react';
import { type RoomEntry, useRoomList } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/protocol';
import { Button, EmptyState, List, ListItem, Mascot, Skeleton } from '@tethercat/ui';
import { memo, useState } from 'react';
import { RoomActionsSheet } from './room-actions-sheet.js';
import { RoomSection } from './room-section.js';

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
      {active.length > 0 && sectionOf(tr('진행 중', 'In progress'), active)}
      {recent.length > 0 && sectionOf(active.length > 0 ? tr('최근', 'Recent') : '', recent)}
      {active.length + recent.length === 0 && (snapshot ? <NoRooms /> : <LoadingRooms />)}
      {archived.length > 0 && (
        <List>
          <ListItem
            title={tr('보관함', 'Archive')}
            meta={archived.length}
            leading={<ArchiveIcon aria-hidden className="size-6" />}
            chevron
            onSelect={onOpenArchive}
          />
        </List>
      )}
      <div className="pointer-events-none sticky bottom-0 mt-auto flex justify-end pt-2">
        <Button
          size="lg"
          icon={<PlusIcon weight="bold" />}
          className="pointer-events-auto shadow-float"
          onClick={onNewChat}
        >
          {tr('새 채팅', 'New chat')}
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
      title={tr('아직 대화가 없어요', 'No chats yet')}
      description={tr(
        '새 채팅을 눌러 PC에 일을 시켜 보세요.',
        'Tap New chat and give your PC something to do.',
      )}
    />
  );
}

/** 처음 연결해 받은 목록이 아직 없을 때만 보입니다. */
function LoadingRooms() {
  return (
    <div className="flex flex-col gap-3">
      <output className="sr-only">{tr('채팅방을 불러오는 중', 'Loading chats')}</output>
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} className="h-18 rounded-card" />
      ))}
    </div>
  );
}
