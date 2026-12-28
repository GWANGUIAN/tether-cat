import { ChatCircleIcon, GearSixIcon, PlugsIcon } from '@phosphor-icons/react';
import type { RoomSession, SyncClient } from '@tethercat/client';
import { cn } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { ChatPage } from '../features/chat/index.js';
import { ConnectionBanner, summarizeConnection, useOnline } from '../features/connection/index.js';
import { ConnectorsPage } from '../features/connectors/index.js';
import { RoomsPage } from '../features/rooms/index.js';
import { SettingsPage } from '../features/settings/index.js';
import { useBack } from '../lib/back-stack.js';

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

export function Home({ client, pcName, onUnpair }: HomeProps) {
  const [tab, setTab] = useState<TabId>('rooms');
  const [room, setRoom] = useState<RoomSession>();
  const connection = summarizeConnection(
    useSyncExternalStore(client.subscribe, client.getState),
    useOnline(),
  );
  useBack(tab !== 'rooms', () => setTab('rooms'));

  if (room) {
    const close = () => {
      room.close();
      setRoom(undefined);
    };
    return <ChatPage client={client} session={room} connection={connection} onBack={close} />;
  }
  return (
    <div className="flex h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <ConnectionBanner summary={connection} />
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        <h1 className="pt-6 pb-4 text-display font-bold">
          {tabs.find(({ id }) => id === tab)?.name}
        </h1>
        {tab === 'rooms' && (
          <RoomsPage client={client} onOpen={(roomId) => setRoom(client.openRoom(roomId))} />
        )}
        {tab === 'connectors' && <ConnectorsPage />}
        {tab === 'settings' && (
          <SettingsPage pcName={pcName} connection={connection} onUnpair={onUnpair} />
        )}
      </main>
      <TabBar current={tab} onSelect={setTab} />
    </div>
  );
}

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
