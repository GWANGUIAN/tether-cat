import { type RowFocus, usePageVisible } from '@tethercat/chat';
import type { RoomSession } from '@tethercat/client';
import { tr } from '@tethercat/protocol';
import { Spinner } from '@tethercat/ui';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { AppState } from '../../shared/app-state.js';
import { ChatPage, NEW_CHAT_DRAFT } from '../features/chat/index.js';
import {
  changeSidebar,
  NARROW_WINDOW,
  RoomDialog,
  type RoomDialogView,
  Sidebar,
  toggleSidebar,
  useSidebarLayout,
} from '../features/rooms/index.js';
import { SearchDialog } from '../features/search/index.js';
import { finishRoomRequest, openSettings, useNavigation } from '../lib/navigation.js';
import { shortcutKey } from '../lib/shortcut.js';
import { useMediaQuery } from '../lib/use-media-query.js';
import type { ChatSession } from './chat-session.js';
import { SettingsWindow } from './settings-window.js';

/** 저장된 대화는 보통 이보다 훨씬 빨리 읽습니다. 늦으면 먼저 화면을 바꿉니다. */
const OPEN_WAIT_MS = 150;
const LAST_ROOM_KEY = 'last-room';

interface OpenRoom {
  /** 같은 방도 새로 열면 바뀝니다. */
  key: number;
  session: RoomSession;
  initialDraft: string;
  focus: RowFocus | undefined;
}

export interface HomeProps extends ChatSession {
  state: AppState;
}

/** 왼쪽의 채팅방 목록, 가운데의 대화, 위에 뜨는 설정 창입니다. */
export function Home({ state, client, attachments }: HomeProps) {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const [room, setRoom] = useState<OpenRoom>();
  const [isSearching, setIsSearching] = useState(false);
  const [dialog, setDialog] = useState<{ roomId: string; view: RoomDialogView }>();
  const { settings, requestedRoom } = useNavigation();
  const { width, isCollapsed, isOverlayOpen } = useSidebarLayout();
  const isNarrow = useMediaQuery(NARROW_WINDOW);
  const openCount = useRef(0);
  const isLoaded = snapshot !== undefined;

  /** 저장된 대화와 쓰던 글을 읽은 뒤에 화면을 바꿔 빈 화면이 스치지 않게 합니다. 마지막에 누른 방을 엽니다. */
  const open = useCallback(
    async (roomId: string | undefined, focus?: RowFocus) => {
      openCount.current += 1;
      const key = openCount.current;
      changeSidebar({ isOverlayOpen: false });
      const session = roomId === undefined ? client.openNewRoom() : client.openRoom(roomId);
      const [initialDraft] = await Promise.all([
        client.readDraft(roomId ?? NEW_CHAT_DRAFT).catch(() => ''),
        Promise.race([session.loaded, wait(OPEN_WAIT_MS)]),
      ]);
      if (key === openCount.current) setRoom({ key, session, initialDraft, focus });
      else session.close();
    },
    [client],
  );
  const openedSession = room?.session;
  useEffect(() => () => openedSession?.close(), [openedSession]);

  const roomId = openedSession?.roomId;
  const openRoom = useCallback(
    (id: string, seq?: number) => void open(id, seq === undefined ? undefined : { seq }),
    [open],
  );
  const openNewChat = useCallback(() => void open(undefined), [open]);
  const openDialog = useCallback(
    (id: string, view: RoomDialogView) => setDialog({ roomId: id, view }),
    [],
  );
  const select = (id: string) => {
    if (id === roomId) changeSidebar({ isOverlayOpen: false });
    else openRoom(id);
  };

  // 지난번에 보던 방부터 보여 줍니다. 알림을 눌러 켰으면 그 방을 엽니다.
  const openFirst = useEffectEvent(() => {
    if (requestedRoom !== undefined) return;
    const last = localStorage.getItem(LAST_ROOM_KEY);
    void open(snapshot?.rooms.some(({ id }) => id === last) && last ? last : undefined);
  });
  useEffect(() => {
    if (isLoaded) openFirst();
  }, [isLoaded]);
  useEffect(() => {
    if (!isLoaded || requestedRoom === undefined) return;
    finishRoomRequest();
    openRoom(requestedRoom);
  }, [isLoaded, requestedRoom, openRoom]);

  // 보고 있던 방이 지워지면 새 채팅을 보여 줍니다. 아직 보내지 않은 새 채팅은 처음부터 목록에 없습니다.
  const isListed = snapshot?.rooms.some(({ id }) => id === roomId) === true;
  const listedId = useRef<string>(undefined);
  useEffect(() => {
    if (roomId === undefined) return;
    if (isListed) {
      listedId.current = roomId;
      localStorage.setItem(LAST_ROOM_KEY, roomId);
    } else {
      localStorage.removeItem(LAST_ROOM_KEY);
      if (listedId.current === roomId) openNewChat();
    }
  }, [isListed, roomId, openNewChat]);

  // 트레이로 내리면 보고 있지 않은 것으로 알려 브라우저 화면도 그만 받습니다.
  const isVisible = usePageVisible();
  const viewedRoomId = isVisible ? roomId : undefined;
  useEffect(() => client.viewRoom(viewedRoomId), [client, viewedRoomId]);

  const { platform } = state.app;
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    // 대화상자나 메뉴가 떠 있으면 그것부터 닫습니다.
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
    if (event.key === 'Escape' && isNarrow && isOverlayOpen) {
      event.preventDefault();
      changeSidebar({ isOverlayOpen: false });
      return;
    }
    const run = {
      KeyN: openNewChat,
      KeyK: () => setIsSearching(true),
      KeyB: toggleSidebar,
      Comma: () => openSettings('status'),
    }[shortcutKey(platform, event) ?? ''];
    if (!run) return;
    event.preventDefault();
    run();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event);
    // 작업 상세보다 먼저 받아, 위에 겹친 목록부터 닫습니다.
    window.addEventListener('keydown', listener, { capture: true });
    return () => window.removeEventListener('keydown', listener, { capture: true });
  }, []);

  if (!room) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner size="lg" label={tr('대화를 불러오는 중', 'Loading chats')} />
      </div>
    );
  }
  const isSidebarShown = isNarrow ? isOverlayOpen : !isCollapsed;
  const isOnList =
    isListed || client.outbox.getMessages().some((message) => message.roomId === roomId);
  return (
    <div className="relative flex h-full min-h-0">
      {isSidebarShown && isNarrow && (
        <button
          type="button"
          aria-label={tr('채팅 목록 닫기', 'Close chat list')}
          className="motion-fade absolute inset-0 z-20 bg-scrim"
          onClick={() => changeSidebar({ isOverlayOpen: false })}
        />
      )}
      {isSidebarShown && (
        <Sidebar
          state={state}
          client={client}
          width={width}
          selectedId={isOnList ? roomId : undefined}
          isOverlay={isNarrow}
          onOpenRoom={select}
          onOpenDialog={openDialog}
          onNewChat={openNewChat}
          onSearch={() => setIsSearching(true)}
        />
      )}
      <main className="relative flex min-w-0 flex-1">
        <ChatPage
          key={room.key}
          state={state}
          client={client}
          attachments={attachments}
          session={room.session}
          initialDraft={room.initialDraft}
          focus={room.focus}
          onOpenRoom={openRoom}
          onOpenDialog={openDialog}
        />
      </main>
      <SearchDialog
        client={client}
        isOpen={isSearching}
        onOpen={openRoom}
        onClose={() => setIsSearching(false)}
      />
      <RoomDialog client={client} opened={dialog} onClose={() => setDialog(undefined)} />
      <SettingsWindow state={state} client={client} page={settings} onOpenRoom={openRoom} />
    </div>
  );
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
