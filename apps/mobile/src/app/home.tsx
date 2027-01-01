import { ChatCircleIcon, GearSixIcon, MagnifyingGlassIcon, PlugsIcon } from '@phosphor-icons/react';
import { errorMessage, type RowFocus, usePageVisible } from '@tethercat/chat';
import type { RoomSession } from '@tethercat/client';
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
import { ChatPage, NEW_CHAT_DRAFT } from '../features/chat/index.js';
import { useConnection } from '../features/connection/index.js';
import { ConnectorsPage } from '../features/connectors/index.js';
import { NotificationAskSheet } from '../features/notifications/index.js';
import {
  type Pc,
  PcSwitchBar,
  useHasActiveRoom,
  usePcName,
  usePcs,
} from '../features/pcs/index.js';
import { ArchivePage, RoomsPage } from '../features/rooms/index.js';
import { SchedulesPage } from '../features/schedules/index.js';
import { SearchPage } from '../features/search/index.js';
import { SettingsPage } from '../features/settings/index.js';
import { TemplatesPage } from '../features/templates/index.js';
import { UpdateBanner } from '../features/updates/index.js';
import { useBack } from '../lib/back-stack.js';
import { usePlatform } from '../lib/platform-context.js';
import type { Arrival } from './arrival.js';
import type { Session } from './session.js';
import { useTabScroll } from './use-tab-scroll.js';
import { t } from '../messages/index.js';

const tabs = [
  { id: 'rooms', name: t('app.chats'), Icon: ChatCircleIcon },
  { id: 'connectors', name: t('app.connectors'), Icon: PlugsIcon },
  { id: 'settings', name: t('app.settings'), Icon: GearSixIcon },
] as const;
export type TabId = (typeof tabs)[number]['id'];

export interface OpenedRoom {
  pcId: string;
  roomId: string;
}

export interface HomeProps {
  /** 이 화면의 요청은 모두 이 PC로 갑니다. PC를 바꾸면 `key`가 바뀌어 새로 그립니다. */
  pc: Pc;
  session: Session;
  /** 누른 알림이나 공유받은 글과 파일입니다. */
  arrival: Arrival | undefined;
  tab: TabId;
  onTabChange: (tab: TabId) => void;
  /** 잠그기 전에 보던 방입니다. 처음 그릴 때 다시 엽니다. */
  openedRoom: RefObject<OpenedRoom | undefined>;
  onRoomChange: (room: OpenedRoom | undefined) => void;
  switcher: RefObject<HTMLButtonElement | null>;
  /** 다른 PC에서 바꿔 왔습니다. */
  isSwitched: boolean;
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
  pc,
  session: phone,
  arrival,
  tab,
  onTabChange,
  openedRoom,
  onRoomChange,
  switcher,
  isSwitched,
}: HomeProps) {
  const { client, attachments } = pc;
  const { finishArrival } = phone;
  const { pcs, openPanel } = usePcs();
  const name = usePcName(pc);
  /** 한 대면 어느 PC인지 적지 않습니다. */
  const pcName = pcs.length > 1 ? name : undefined;
  const [room, setRoom] = useState<OpenRoom>();
  const [overlay, setOverlay] = useState<'search' | 'archive' | 'schedules' | 'templates'>();
  const isOpening = useRef(false);
  const isMounted = useRef(false);
  const openCount = useRef(0);
  const toast = useToast();
  const connection = useConnection(client);
  const platform = usePlatform();
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const hasActiveRoom = useHasActiveRoom(pcs);
  const isBusy = room !== undefined || hasActiveRoom;
  useEffect(() => {
    platform.setBusy(isBusy);
    return () => platform.setBusy(false);
  }, [platform, isBusy]);
  const { scroller, selectTab } = useTabScroll(tab, onTabChange);
  useBack(tab !== 'rooms', () => selectTab('rooms'));

  const isVisible = usePageVisible();
  const roomId = room?.session.roomId;
  const viewedRoomId = isVisible ? roomId : undefined;
  useEffect(() => client.viewRoom(viewedRoomId), [client, viewedRoomId]);
  useEffect(() => () => client.viewRoom(undefined), [client]);
  const session = room?.session;
  useEffect(() => () => session?.close(), [session]);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  /** 저장된 대화와 쓰던 글을 읽은 뒤에 화면을 바꿔, 빈 화면이나 스켈레톤이 스치지 않게 합니다. */
  const open = useCallback(
    async (start: () => RoomSession, draftKey?: string, { focus, addedText }: OpenOptions = {}) => {
      if (isOpening.current) return;
      isOpening.current = true;
      openPanel(undefined);
      const opened = start();
      const key = draftKey ?? opened.roomId;
      const [draft] = await Promise.all([
        client.readDraft(key).catch(() => ''),
        Promise.race([opened.loaded, wait(OPEN_WAIT_MS)]),
      ]);
      const initialDraft = [draft, addedText].filter(Boolean).join('\n');
      // 보관하지 못해도 입력창에는 보입니다.
      if (addedText !== undefined) client.saveDraft(key, initialDraft).catch(() => {});
      isOpening.current = false;
      // 읽는 동안 PC를 바꿨거나 앱이 잠겼습니다.
      if (!isMounted.current) {
        opened.close();
        return;
      }
      openCount.current += 1;
      setRoom({ key: openCount.current, session: opened, initialDraft, focus });
      onRoomChange(draftKey === undefined ? { pcId: pc.id, roomId: opened.roomId } : undefined);
    },
    [client, pc.id, openPanel, onRoomChange],
  );
  const openRoom = useCallback(
    (id: string, seq?: number) => {
      // 알림의 방을 찾는 동안 직접 다른 방을 열었으면 그 방에 있게 둡니다.
      finishArrival();
      void open(() => client.openRoom(id), undefined, seq === undefined ? {} : { focus: { seq } });
    },
    [client, open, finishArrival],
  );
  const openNewChat = useCallback(() => {
    finishArrival();
    void open(() => client.openNewRoom(), NEW_CHAT_DRAFT);
  }, [client, open, finishArrival]);
  const openArchive = useCallback(() => setOverlay('archive'), []);
  const close = () => {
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
    const last = openedRoom.current;
    // 다른 PC에서 보던 방은 그 PC로 돌아가도 다시 열지 않습니다.
    if (last?.pcId !== pc.id) onRoomChange(undefined);
    else if (!arrival) void open(() => client.openRoom(last.roomId));
  });
  useEffect(() => reopen(), []);

  const showNotified = useEffectEvent((id: string, ref: string) => {
    finishArrival();
    if (room && roomId === id) {
      openPanel(undefined);
      setRoom({ ...room, focus: { ref } });
      return;
    }
    void open(() => client.openRoom(id), undefined, { focus: { ref } });
  });
  const failNotified = useEffectEvent((error: unknown) => {
    finishArrival();
    toast({ title: errorMessage(error), tone: 'danger' });
  });
  const notifiedRef =
    arrival?.kind === 'notification' && arrival.pcId === pc.id ? arrival.ref : undefined;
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

  const putShared = useEffectEvent(() => {
    const arrived = phone.takeShared(pc.id);
    if (!arrived) return;
    const { shared, target } = arrived;
    const id = target?.roomId;
    // 사진을 줄이는 동안에도 입력창에 자리가 보입니다.
    void attachments
      .add(id ?? NEW_CHAT_DRAFT, shared.files)
      .then((problems) => problems.forEach((title) => toast({ title, tone: 'danger' })));
    const options = shared.text === '' ? {} : { addedText: shared.text };
    if (id === undefined) void open(() => client.openNewRoom(), NEW_CHAT_DRAFT, options);
    else void open(() => client.openRoom(id), undefined, options);
  });
  const isShareHere = arrival?.kind === 'share' && arrival.target?.pcId === pc.id;
  useEffect(() => {
    if (isShareHere) putShared();
  }, [isShareHere]);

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
        <PcSwitchBar connection={connection} ref={switcher} />
        <main
          ref={scroller}
          className={cn('min-h-0 flex-1 overflow-y-auto px-4 pb-6', isSwitched && 'motion-appear')}
        >
          <div className="flex items-start justify-between gap-2 pb-4">
            <h1 className="text-display font-bold">{tabs.find(({ id }) => id === tab)?.name}</h1>
            {tab === 'rooms' && (
              <IconButton
                label={t('app.search-chats')}
                icon={<MagnifyingGlassIcon weight="bold" />}
                onClick={() => setOverlay('search')}
              />
            )}
          </div>
          {tab === 'rooms' && <UpdateBanner onOpen={() => selectTab('settings')} />}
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
              pc={pc}
              lock={phone.lock}
              connection={connection}
              onOpenSchedules={() => setOverlay('schedules')}
              onOpenTemplates={() => setOverlay('templates')}
            />
          )}
        </main>
        <TabBar current={tab} onSelect={selectTab} />
        {overlay === 'search' && (
          <SearchPage
            client={client}
            isOnline={synced}
            pcName={pcName}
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
          newChatKey={pc.newChatKey}
          pcName={pcName}
          session={room.session}
          initialDraft={room.initialDraft}
          focus={room.focus}
          connection={connection}
          onBack={close}
          onOpenRoom={openRoom}
        />
      )}
      <NotificationAskSheet />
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
      aria-label={t('app.main-menu')}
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
