import { PlusIcon } from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import type { RoomSummary, Snapshot } from '@tethercat/protocol';
import { Button, EmptyState, List, Mascot, RoomListItem, Skeleton, useToast } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { errorMessage } from '../../lib/errors.js';
import { formatRoomTime } from './room-time.js';

export interface RoomsPageProps {
  client: SyncClient;
  onOpen: (roomId: string) => void;
}

export function RoomsPage({ client, onOpen }: RoomsPageProps) {
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const [creating, setCreating] = useState(false);
  const toast = useToast();

  const create = async () => {
    setCreating(true);
    try {
      onOpen(await client.createRoom({ permissionMode: 'ask', connectorIds: [] }));
    } catch (error) {
      toast({ title: errorMessage(error), tone: 'danger' });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <RoomList snapshot={snapshot} synced={synced} onOpen={onOpen} />
      <Button
        size="lg"
        icon={<PlusIcon weight="bold" />}
        loading={creating}
        disabled={!synced}
        onClick={() => void create()}
      >
        새 채팅
      </Button>
    </div>
  );
}

function RoomList({
  snapshot,
  synced,
  onOpen,
}: {
  snapshot: Snapshot | undefined;
  synced: boolean;
  onOpen: (roomId: string) => void;
}) {
  if (!snapshot) {
    return (
      <div className="flex flex-col gap-3" aria-hidden>
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-18 rounded-card" />
        ))}
      </div>
    );
  }
  const rooms = snapshot.rooms.filter(({ archived }) => !archived).toSorted(byPinnedAndRecent);
  if (rooms.length === 0) {
    return (
      <EmptyState
        image={<Mascot pose="empty-chat" size={140} />}
        title="아직 대화가 없어요"
        description="새 채팅을 눌러 PC에 일을 시켜 보세요."
      />
    );
  }
  const folders = new Map(snapshot.workspaces.map(({ id, name }) => [id, name]));
  return (
    <List aria-label="채팅방">
      {rooms.map((room) => (
        <RoomListItem
          key={room.id}
          title={room.title}
          time={formatRoomTime(room.updatedAt)}
          folder={room.workspaceId === undefined ? undefined : folders.get(room.workspaceId)}
          // 확인되지 않은 "작업 중"은 보여 주지 않습니다. 이미 끝났을 수 있습니다.
          activity={synced ? activityOf(room) : undefined}
          pinnedLabel={room.pinned ? '고정함' : undefined}
          onSelect={() => onOpen(room.id)}
        />
      ))}
    </List>
  );
}

const byPinnedAndRecent = (a: RoomSummary, b: RoomSummary) =>
  Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt;

function activityOf({ status }: RoomSummary) {
  if (status === 'waiting') return { state: 'waiting', label: '확인을 기다려요' } as const;
  if (status === 'running') return { state: 'working', label: '작업 중' } as const;
  return status === 'queued'
    ? ({ state: 'working', label: '순서를 기다려요' } as const)
    : undefined;
}
