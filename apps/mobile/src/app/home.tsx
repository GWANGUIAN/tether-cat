import { ChatCircleIcon, GearSixIcon, MagnifyingGlassIcon, PlugsIcon } from '@phosphor-icons/react';
import type { RoomSession, SyncClient } from '@tethercat/client';
import { cn, IconButton, useToast } from '@tethercat/ui';
import {
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { AttachmentDrafts } from '../features/attachments/index.js';
import type { AppLock } from '../features/app-lock/index.js';
import { ChatPage, isActiveStatus, NEW_CHAT_DRAFT, type RowFocus } from '../features/chat/index.js';
import { ConnectionBanner, useConnection } from '../features/connection/index.js';
import { ConnectorsPage } from '../features/connectors/index.js';
import {
  NotificationAskSheet,
  type NotificationCenter,
  NotificationsContext,
} from '../features/notifications/index.js';
import { ArchivePage, RoomsPage } from '../features/rooms/index.js';
import { SchedulesPage } from '../features/schedules/index.js';
import { SearchPage } from '../features/search/index.js';
import { SettingsPage } from '../features/settings/index.js';
import { ShareSheet } from '../features/share/index.js';
import { TemplatesPage } from '../features/templates/index.js';
import { UpdateBanner, UpdateContext, usePhoneUpdate } from '../features/updates/index.js';
import { useBack } from '../lib/back-stack.js';
import { errorMessage } from '../lib/errors.js';
import { usePageVisible } from '../lib/page-visible.js';
import { usePlatform } from '../lib/platform-context.js';
import type { Arrival } from './arrival.js';

const tabs = [
  { id: 'rooms', name: '채팅', Icon: ChatCircleIcon },
  { id: 'connectors', name: '연동', Icon: PlugsIcon },
  { id: 'settings', name: '설정', Icon: GearSixIcon },
] as const;
type TabId = (typeof tabs)[number]['id'];

export interface HomeProps {
  client: SyncClient;
  notifications: NotificationCenter;
  attachments: AttachmentDrafts;
  lock: AppLock;
  pcName: string;
  /** 누른 알림이나 공유받은 글과 파일입니다. */
  arrival: Arrival | undefined;
  onArrivalHandled: () => void;
  /** 잠그기 전에 보던 방입니다. 처음 그릴 때 다시 엽니다. */
  openedRoomId: RefObject<string | undefined>;
  onRoomChange: (roomId: string | undefined) => void;
  onUnpair: () => void;
}

/** 저장된 대화는 보통 이보다 훨씬 빨리 읽습니다. 늦으면 먼저 화면을 바꿉니다. */
const OPEN_WAIT_MS = 150;

interface OpenRoom {
  /** 같은 방도 새로 열면 바뀝니다. */
  key: number;
  session: RoomSession;
  initialDraft: string;
  focus: RowFocus | undefined;
}

interface OpenOptions {
  focus?: RowFocus;
  /** 쓰던 글 뒤에 붙입니다. */
  addedText?: string;
}

export function Home({
  client,
  notifications,
  attachments,
  lock,
  pcName,
  arrival,
  onArrivalHandled,
  openedRoomId,
  onRoomChange,
  onUnpair,
}: HomeProps) {
  const [tab, setTab] = useState<TabId>('rooms');
  const [room, setRoom] = useState<OpenRoom>();
  const [overlay, setOverlay] = useState<'search' | 'archive' | 'schedules' | 'templates'>();
  const isOpening = useRef(false);
  const openCount = useRef(0);
  const toast = useToast();
  const connection = useConnection(client);
  const update = usePhoneUpdate(client);
  const platform = usePlatform();
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const isBusy =
    room !== undefined || snapshot?.rooms.some((r) => isActiveStatus(r.status)) === true;
  useEffect(() => {
    platform.setBusy(isBusy);
    return () => platform.setBusy(false);
  }, [platform, isBusy]);
  useBack(tab !== 'rooms', () => setTab('rooms'));

  const isVisible = usePageVisible();
  const roomId = room?.session.roomId;
  const viewedRoomId = isVisible ? roomId : undefined;
  useEffect(() => client.viewRoom(viewedRoomId), [client, viewedRoomId]);
  useEffect(() => () => client.viewRoom(undefined), [client]);

  /** 저장된 대화와 쓰던 글을 읽은 뒤에 화면을 바꿔, 빈 화면이나 스켈레톤이 스치지 않게 합니다. */
  const open = useCallback(
    async (start: () => RoomSession, draftKey?: string, { focus, addedText }: OpenOptions = {}) => {
      if (isOpening.current) return;
      isOpening.current = true;
      const session = start();
      const key = draftKey ?? session.roomId;
      const [draft] = await Promise.all([
        client.readDraft(key).catch(() => ''),
        Promise.race([session.loaded, wait(OPEN_WAIT_MS)]),
      ]);
      const initialDraft = [draft, addedText].filter(Boolean).join('\n');
      // 보관하지 못해도 입력창에는 보입니다.
      if (addedText !== undefined) client.saveDraft(key, initialDraft).catch(() => {});
      isOpening.current = false;
      openCount.current += 1;
      setRoom({ key: openCount.current, session, initialDraft, focus });
      onRoomChange(draftKey === undefined ? session.roomId : undefined);
    },
    [client, onRoomChange],
  );
  const openRoom = useCallback(
    (id: string, seq?: number) => {
      // 알림의 방을 찾는 동안 직접 다른 방을 열었으면 그 방에 있게 둡니다.
      onArrivalHandled();
      void open(() => client.openRoom(id), undefined, seq === undefined ? {} : { focus: { seq } });
    },
    [client, open, onArrivalHandled],
  );
  const openNewChat = useCallback(() => {
    onArrivalHandled();
    void open(() => client.openNewRoom(), NEW_CHAT_DRAFT);
  }, [client, open, onArrivalHandled]);
  const openArchive = useCallback(() => setOverlay('archive'), []);
  const close = () => {
    room?.session.close();
    setRoom(undefined);
    onRoomChange(undefined);
  };

  // 보고 있던 방이 지워지면 목록으로 돌아갑니다. 아직 보내지 않은 새 채팅은 처음부터 PC에 없습니다.
  const isRoomOnPc = snapshot?.rooms.some(({ id }) => id === roomId) === true;
  const seenOnPc = useRef<string>(undefined);
  const closeDeleted = useEffectEvent(close);
  useEffect(() => {
    if (isRoomOnPc) seenOnPc.current = roomId;
    else if (roomId !== undefined && roomId === seenOnPc.current) closeDeleted();
  }, [isRoomOnPc, roomId]);

  const reopen = useEffectEvent(() => {
    const id = openedRoomId.current;
    if (id !== undefined && !arrival) void open(() => client.openRoom(id));
  });
  useEffect(() => reopen(), []);

  const showNotified = useEffectEvent((id: string, ref: string) => {
    onArrivalHandled();
    if (room && roomId === id) {
      setRoom({ ...room, focus: { ref } });
      return;
    }
    room?.session.close();
    void open(() => client.openRoom(id), undefined, { focus: { ref } });
  });
  const failNotified = useEffectEvent((error: unknown) => {
    onArrivalHandled();
    toast({ title: errorMessage(error), tone: 'danger' });
  });
  const notifiedRef = arrival?.kind === 'notification' ? arrival.ref : undefined;
  useEffect(() => {
    // 끊겨 있으면 다시 이어진 뒤에 찾습니다.
    if (notifiedRef === undefined || !synced) return undefined;
    let isCurrent = true;
    client.findNotificationRoom(notifiedRef).then(
      (id) => isCurrent && showNotified(id, notifiedRef),
      (error: unknown) => {
        // 찾는 중에 끊긴 것이면 다시 이어졌을 때 새로 찾습니다.
        if (isCurrent && client.getState().synced) failNotified(error);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [client, notifiedRef, synced]);

  const shared = arrival?.kind === 'share' ? arrival.shared : undefined;
  const warn = useCallback((title: string) => toast({ title, tone: 'danger' }), [toast]);
  useEffect(() => {
    if (!shared) return;
    if (shared.failed > 0) warn(`파일 ${shared.failed}개를 읽지 못했습니다.`);
    if (shared.text === '' && shared.files.length === 0) onArrivalHandled();
  }, [shared, warn, onArrivalHandled]);
  const putShared = (id: string | undefined) => {
    onArrivalHandled();
    if (!shared) return;
    room?.session.close();
    // 사진을 줄이는 동안에도 입력창에 자리가 보입니다.
    void attachments
      .add(id ?? NEW_CHAT_DRAFT, shared.files)
      .then((problems) => problems.forEach(warn));
    const options = shared.text === '' ? {} : { addedText: shared.text };
    if (id === undefined) void open(() => client.openNewRoom(), NEW_CHAT_DRAFT, options);
    else void open(() => client.openRoom(id), undefined, options);
  };

  return (
    <NotificationsContext value={notifications}>
      <UpdateContext value={update}>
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
            <div className="flex items-start justify-between gap-2 pb-4">
              <h1 className="text-display font-bold">{tabs.find(({ id }) => id === tab)?.name}</h1>
              {tab === 'rooms' && (
                <IconButton
                  label="채팅 검색"
                  icon={<MagnifyingGlassIcon weight="bold" />}
                  onClick={() => setOverlay('search')}
                />
              )}
            </div>
            {tab === 'rooms' && <UpdateBanner onOpen={() => setTab('settings')} />}
            {tab === 'rooms' && (
              <RoomsPage
                client={client}
                onOpen={openRoom}
                onNewChat={openNewChat}
                onOpenArchive={openArchive}
              />
            )}
            {tab === 'connectors' && <ConnectorsPage client={client} />}
            {tab === 'settings' && (
              <SettingsPage
                client={client}
                pcName={pcName}
                lock={lock}
                connection={connection}
                onOpenSchedules={() => setOverlay('schedules')}
                onOpenTemplates={() => setOverlay('templates')}
                onUnpair={onUnpair}
              />
            )}
          </main>
          <TabBar current={tab} onSelect={setTab} />
          {overlay === 'search' && (
            <SearchPage
              client={client}
              isOnline={synced}
              onOpen={openRoom}
              onClose={() => setOverlay(undefined)}
            />
          )}
          {overlay === 'schedules' && (
            <SchedulesPage
              client={client}
              onOpenRoom={openRoom}
              onClose={() => setOverlay(undefined)}
            />
          )}
          {overlay === 'templates' && (
            <TemplatesPage client={client} onClose={() => setOverlay(undefined)} />
          )}
          {overlay === 'archive' && (
            <ArchivePage client={client} onOpen={openRoom} onClose={() => setOverlay(undefined)} />
          )}
        </div>
        {room && (
          <ChatPage
            key={room.key}
            client={client}
            attachments={attachments}
            session={room.session}
            initialDraft={room.initialDraft}
            focus={room.focus}
            connection={connection}
            onBack={close}
            onOpenRoom={openRoom}
          />
        )}
        <NotificationAskSheet />
        <ShareSheet
          client={client}
          shared={shared}
          onSelect={putShared}
          onClose={onArrivalHandled}
        />
      </UpdateContext>
    </NotificationsContext>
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
