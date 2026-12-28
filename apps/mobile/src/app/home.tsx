import { ChatCircleIcon, GearSixIcon, PlugsIcon } from '@phosphor-icons/react';
import type { RoomSession, SyncClient } from '@tethercat/client';
import { cn } from '@tethercat/ui';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ChatPage, isActiveStatus, NEW_CHAT_DRAFT } from '../features/chat/index.js';
import { ConnectionBanner, useConnection } from '../features/connection/index.js';
import { ConnectorsPage } from '../features/connectors/index.js';
import { RoomsPage } from '../features/rooms/index.js';
import { SettingsPage } from '../features/settings/index.js';
import { useBack } from '../lib/back-stack.js';
import { usePlatform } from '../lib/platform-context.js';

const tabs = [
  { id: 'rooms', name: '채팅', Icon: ChatCircleIcon },
  { id: 'connectors', name: '연동', Icon: PlugsIcon },
  { id: 'settings', name: '설정', Icon: GearSixIcon },
] as const;
type TabId = (typeof tabs)[number]['id'];

export interface HomeProps {
  client: SyncClient;
  pcName: string;
  onUnpair: () => void;
}

/** 저장된 대화는 보통 이보다 훨씬 빨리 읽습니다. 늦으면 먼저 화면을 바꿉니다. */
const OPEN_WAIT_MS = 150;

interface OpenRoom {
  session: RoomSession;
  initialDraft: string;
}

export function Home({ client, pcName, onUnpair }: HomeProps) {
  const [tab, setTab] = useState<TabId>('rooms');
  const [room, setRoom] = useState<OpenRoom>();
  const isOpening = useRef(false);
  const connection = useConnection(client);
  const platform = usePlatform();
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const isBusy =
    room !== undefined || snapshot?.rooms.some((r) => isActiveStatus(r.status)) === true;
  useEffect(() => {
    platform.setBusy(isBusy);
    return () => platform.setBusy(false);
  }, [platform, isBusy]);
  useBack(tab !== 'rooms', () => setTab('rooms'));

  /** 저장된 대화와 쓰던 글을 읽은 뒤에 화면을 바꿔, 빈 화면이나 스켈레톤이 스치지 않게 합니다. */
  const open = useCallback(
    async (start: () => RoomSession, draftKey?: string) => {
      if (isOpening.current) return;
      isOpening.current = true;
      const session = start();
      const [initialDraft] = await Promise.all([
        client.readDraft(draftKey ?? session.roomId).catch(() => ''),
        Promise.race([session.loaded, wait(OPEN_WAIT_MS)]),
      ]);
      isOpening.current = false;
      setRoom({ session, initialDraft });
    },
    [client],
  );
  const openRoom = useCallback(
    (roomId: string) => void open(() => client.openRoom(roomId)),
    [client, open],
  );
  const openNewChat = useCallback(
    () => void open(() => client.openNewRoom(), NEW_CHAT_DRAFT),
    [client, open],
  );
  const close = () => {
    room?.session.close();
    setRoom(undefined);
  };

  return (
    <>
      {/* 채팅을 닫았을 때 보던 자리가 그대로이도록 뒤에 남겨 둡니다. */}
      <div
        inert={room !== undefined}
        className={cn(
          'flex h-dvh flex-col pt-[env(safe-area-inset-top)]',
          room && 'invisible absolute inset-x-0 top-0',
        )}
      >
        {/* 안내가 나타나도 목록이 밀리지 않게 자리를 비워 둡니다. */}
        <div className="min-h-10">
          <ConnectionBanner summary={connection} />
        </div>
        <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          <h1 className="pb-4 text-display font-bold">{tabs.find(({ id }) => id === tab)?.name}</h1>
          {tab === 'rooms' && (
            <RoomsPage client={client} onOpen={openRoom} onNewChat={openNewChat} />
          )}
          {tab === 'connectors' && <ConnectorsPage client={client} />}
          {tab === 'settings' && (
            <SettingsPage
              client={client}
              pcName={pcName}
              connection={connection}
              onUnpair={onUnpair}
            />
          )}
        </main>
        <TabBar current={tab} onSelect={setTab} />
      </div>
      {room && (
        <ChatPage
          key={room.session.roomId}
          client={client}
          session={room.session}
          initialDraft={room.initialDraft}
          connection={connection}
          onBack={close}
        />
      )}
    </>
  );
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function TabBar({ current, onSelect }: { current: TabId; onSelect: (tab: TabId) => void }) {
  return (
    <nav
      aria-label="주 메뉴"
      className="flex bg-bg px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]"
    >
      {tabs.map(({ id, name, Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={id === current ? 'page' : undefined}
          onClick={() => onSelect(id)}
          className={cn(
            'pressable focus-ring flex flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-caption font-medium',
            id === current ? 'text-text' : 'text-text-muted',
          )}
        >
          <Icon weight={id === current ? 'fill' : 'regular'} className="size-6" aria-hidden />
          {name}
        </button>
      ))}
    </nav>
  );
}
