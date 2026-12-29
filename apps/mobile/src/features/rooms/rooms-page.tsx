import { ArchiveIcon, PlusIcon } from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import { Button, EmptyState, List, ListItem, Mascot, Skeleton } from '@tethercat/ui';
import { memo, useState } from 'react';
import { RoomActionsSheet } from './room-actions-sheet.js';
import type { RoomEntry } from './room-list.js';
import { RoomSection } from './room-section.js';
import { useRoomList } from './use-room-list.js';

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
      {active.length > 0 && sectionOf('진행 중', active)}
      {recent.length > 0 && sectionOf(active.length > 0 ? '최근' : '', recent)}
      {active.length + recent.length === 0 && (snapshot ? <NoRooms /> : <LoadingRooms />)}
      {archived.length > 0 && (
        <List>
          <ListItem
            title="보관함"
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
          새 채팅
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
      title="아직 대화가 없어요"
      description="새 채팅을 눌러 PC에 일을 시켜 보세요."
    />
  );
}

/** 처음 연결해 받은 목록이 아직 없을 때만 보입니다. */
function LoadingRooms() {
  return (
    <div className="flex flex-col gap-3">
      <output className="sr-only">채팅방을 불러오는 중</output>
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} className="h-18 rounded-card" />
      ))}
    </div>
  );
}
