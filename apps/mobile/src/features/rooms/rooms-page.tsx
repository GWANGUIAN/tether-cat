import { PlusIcon } from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import { Button, EmptyState, List, Mascot, RoomListItem, Skeleton } from '@tethercat/ui';
import { memo, useState, useSyncExternalStore } from 'react';
import { RoomActionsSheet } from './room-actions-sheet.js';
import { buildRoomList, type RoomEntry } from './room-list.js';
import { formatRoomTime } from './room-time.js';

export interface RoomsPageProps {
  client: SyncClient;
  onOpen: (roomId: string) => void;
  onNewChat: () => void;
}

export const RoomsPage = memo(function RoomsPage({ client, onOpen, onNewChat }: RoomsPageProps) {
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const unread = useSyncExternalStore(client.reads.subscribe, client.reads.getUnread);
  const outbox = useSyncExternalStore(client.outbox.subscribe, client.outbox.getMessages);
  const [menuRoomId, setMenuRoomId] = useState<string>();
  const { active, recent } = buildRoomList({
    snapshot: snapshot ?? { rooms: [], workspaces: [] },
    synced,
    unread,
    outbox,
  });
  const sectionOf = (name: string, entries: readonly RoomEntry[]) => (
    <RoomSection name={name} entries={entries} onOpen={onOpen} onMenu={setMenuRoomId} />
  );

  return (
    <div className="flex min-h-full flex-col gap-4">
      {active.length > 0 && sectionOf('진행 중', active)}
      {recent.length > 0 && sectionOf(active.length > 0 ? '최근' : '', recent)}
      {active.length + recent.length === 0 && (snapshot ? <NoRooms /> : <LoadingRooms />)}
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

function RoomSection({
  name,
  entries,
  onOpen,
  onMenu,
}: {
  /** 나눌 필요가 없으면 비웁니다. */
  name: string;
  entries: readonly RoomEntry[];
  onOpen: (roomId: string) => void;
  onMenu: (roomId: string) => void;
}) {
  return (
    <section>
      {name !== '' && <h2 className="px-3 pb-1 text-label font-bold text-text-muted">{name}</h2>}
      <List aria-label={name === '' ? '채팅방' : `${name} 채팅방`}>
        {entries.map(({ id, title, preview, updatedAt, folder, activity, ...entry }) => (
          <RoomListItem
            key={id}
            title={title}
            preview={preview}
            time={formatRoomTime(updatedAt)}
            folder={folder}
            activity={activity}
            unread={{ count: entry.unread, label: `읽지 않은 메시지 ${entry.unread}개` }}
            pinnedLabel={entry.pinned ? '고정함' : undefined}
            onSelect={() => onOpen(id)}
            onLongPress={entry.summary && (() => onMenu(id))}
          />
        ))}
      </List>
    </section>
  );
}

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
