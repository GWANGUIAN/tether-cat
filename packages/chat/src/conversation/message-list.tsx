import type { RoomSession, SyncClient } from '@tethercat/client';
import { plural, tr } from '@tethercat/i18n';
import type { RoomStatus } from '@tethercat/protocol';
import { Button, EmptyState, Mascot, ScrollToBottom, Skeleton } from '@tethercat/ui';
import {
  type ComponentType,
  memo,
  type MouseEvent,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useChatActions } from '../chat-actions.js';
import { usePageVisible } from '../page-visible.js';
import { AnswerAnnouncer } from './answer-announcer.js';
import { isActiveStatus, liveStatusText } from './chat-status.js';
import { LiveStatus } from './live-status.js';
import type { MessageMenuProps, MessageTarget } from './message-target.js';
import { OlderMessages } from './older-messages.js';
import { findResend } from './resend.js';
import { RowView } from './row-view.js';
import { buildRows, findPendingRequest, isAnswer, type Row } from './rows.js';
import { useChatScroll } from './use-chat-scroll.js';
import { type RowFocus, useRowFocus } from './use-row-focus.js';

/** 방을 열 때 먼저 그리는 줄의 수입니다. 화면을 채우고 남으며, 나머지는 바로 뒤에 그립니다. */
const FIRST_ROWS = 14;

export interface MessageListProps {
  client: SyncClient;
  session: RoomSession;
  focus: RowFocus | undefined;
  status: RoomStatus;
  isOnline: boolean;
  /** PC가 새 작업을 받지 않습니다. */
  isPaused: boolean;
  /** 메시지를 길게 누르거나 오른쪽 버튼으로 누르면 여는 메뉴입니다. */
  MessageMenu: ComponentType<MessageMenuProps>;
}

export const MessageList = memo(function MessageList(props: MessageListProps) {
  const { client, session, isOnline } = props;
  const view = useSyncExternalStore(session.subscribe, session.getView);
  const messages = useSyncExternalStore(client.outbox.subscribe, client.outbox.getMessages);
  const outbox = useMemo(
    () => messages.filter(({ roomId }) => roomId === session.roomId),
    [messages, session.roomId],
  );
  const { texts } = useChatActions();
  const isEmpty = view.room.items.length + view.streaming.length + outbox.length === 0;
  if (!isEmpty) {
    return <Conversation {...props} view={view} outbox={outbox} />;
  }
  if (view.status === 'loading' && isOnline) return <LoadingMessages />;
  return (
    <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto">
      {view.status === 'loading' ? (
        <EmptyState
          image={<Mascot pose="sleeping" size={140} />}
          title={tr('아직 받지 않은 대화예요', 'This chat hasn’t been downloaded yet')}
          description={texts.loadLater}
        />
      ) : (
        <EmptyState
          image={<Mascot pose="hello" size={140} />}
          title={tr('무엇을 도와드릴까요?', 'What can I do for you?')}
          description={texts.newChat}
        />
      )}
    </div>
  );
});

interface ConversationProps extends MessageListProps {
  view: ReturnType<RoomSession['getView']>;
  outbox: ReturnType<SyncClient['outbox']['getMessages']>;
}

function Conversation({
  client,
  session,
  focus,
  status,
  isOnline,
  isPaused,
  MessageMenu,
  view,
  outbox,
}: ConversationProps) {
  const { roomId, opening } = session;
  const { room, hasOlder, streaming } = view;
  const { keepsScrollPosition, texts } = useChatActions();
  const scroller = useRef<HTMLDivElement>(null);
  const [menuTarget, setMenuTarget] = useState<MessageTarget>();
  /** 방을 열 때 안 읽은 답변이 있었을 때만 표시합니다. 보고 있는 동안 온 답변에는 붙이지 않습니다. */
  const [unreadAfter] = useState(() =>
    room.items.some((item) => isAnswer(item) && item.seq > opening.readSeq)
      ? opening.readSeq
      : undefined,
  );
  const [seenSeq, setSeenSeq] = useState(unreadAfter ?? room.lastSeq);
  const [showsAll, setShowsAll] = useState(
    unreadAfter !== undefined || opening.position !== undefined || focus !== undefined,
  );

  const isActive = isActiveStatus(status);
  const rows = useMemo(
    () => buildRows({ view: { room, hasOlder, streaming }, outbox, isActive, unreadAfter }),
    [room, hasOlder, streaming, outbox, isActive, unreadAfter],
  );
  const { atBottom, isAway, scrollToBottom } = useChatScroll({
    scroller,
    isReady: true,
    opening,
    keepsScrollPosition,
    onLeave: (position) => client.savePosition(roomId, position),
  });

  useRowFocus({ scroller, session, rows, focus, isReady: showsAll, isOnline });

  useEffect(() => startTransition(() => setShowsAll(true)), []);

  const isVisible = usePageVisible();
  const isReading = atBottom && isVisible;
  if (isReading && seenSeq !== room.lastSeq) setSeenSeq(room.lastSeq);
  useEffect(() => {
    if (isReading) client.reads.markRead(roomId, room.lastSeq);
  }, [isReading, room.lastSeq, client, roomId]);

  // 내가 보낸 글은 어디를 읽고 있었든 보여 줍니다.
  const newestSentAt = Math.max(0, ...outbox.map(({ createdAt }) => createdAt));
  const shownSentAt = useRef(newestSentAt);
  useEffect(() => {
    if (newestSentAt <= shownSentAt.current) return;
    shownSentAt.current = newestSentAt;
    scrollToBottom();
  }, [newestSentAt, scrollToBottom]);

  const newCount = atBottom
    ? 0
    : streaming.length + room.items.filter((item) => isAnswer(item) && item.seq > seenSeq).length;

  const pendingRequest = isOnline ? findPendingRequest(room.items) : undefined;
  const showRequest = () =>
    scroller.current
      ?.querySelector(`[data-row="${CSS.escape(pendingRequest?.id ?? '')}"]`)
      ?.scrollIntoView({ block: 'center' });

  const openMenu = (event: MouseEvent) => {
    const element = event.target instanceof Element ? event.target.closest('[data-row]') : null;
    const row = rows.find(({ key }) => key === element?.getAttribute('data-row'));
    const target = row && toMenuTarget(row);
    if (!target) return;
    event.preventDefault();
    const resend =
      row.kind === 'user' && row.messageId !== undefined && outbox.length === 0 && !isActive
        ? findResend(room, row.messageId)
        : undefined;
    const canFork = row.kind === 'answer' && row.canFork && isOnline && !isActive;
    setMenuTarget({
      ...target,
      position: { x: event.clientX, y: event.clientY },
      ...(resend && { resend }),
      ...(canFork && { forkFrom: row.key }),
    });
  };

  return (
    <div className="relative min-h-0 flex-1">
      {/* 거꾸로 쌓으면 새 글이 와도, 이전 대화를 위에 붙여도 보던 위치가 그대로입니다. */}
      <div
        ref={scroller}
        data-chat-scroller
        // 직접 자리를 지킬 때는 브라우저의 보정과 높이 추정을 꺼야 옮길 거리가 정확합니다.
        data-self-anchored={keepsScrollPosition ? undefined : ''}
        className="group/chat flex h-full flex-col-reverse overflow-y-auto overscroll-contain pb-3 select-none compact:pb-6 compact:select-text data-self-anchored:[overflow-anchor:none]"
        onContextMenu={openMenu}
      >
        <section aria-label={tr('대화', 'Chat')}>
          {showsAll && hasOlder && (
            // 다시 연결되면 실패했던 불러오기를 새로 시작합니다.
            <OlderMessages
              key={`${firstSeq(rows)} ${isOnline}`}
              session={session}
              scroller={scroller}
            />
          )}
          {(showsAll ? rows : rows.slice(-FIRST_ROWS)).map((row) => (
            <RowView key={row.key} row={row} isOnline={isOnline} />
          ))}
          <LiveStatus
            text={liveStatusText({
              status,
              isSending: outbox.some((m) => m.status !== 'failed' && m.status !== 'expired'),
              view,
              synced: isOnline,
              isPaused,
              texts,
            })}
          />
        </section>
      </div>
      {isAway && pendingRequest && (
        <Button
          size="sm"
          className="absolute bottom-4.5 left-4 compact:left-5"
          onClick={showRequest}
        >
          {tr('답을 기다리는 요청 보기', 'Go to the request waiting for you')}
        </Button>
      )}
      {(isAway || newCount > 0) && (
        <ScrollToBottom
          label={
            newCount > 0
              ? tr(
                  `맨 아래로, 새 메시지 ${newCount}개`,
                  `Jump to the bottom, ${plural(newCount, 'new message')}`,
                )
              : tr('맨 아래로', 'Jump to the bottom')
          }
          count={newCount}
          className="absolute right-4 bottom-3 compact:right-5"
          onClick={scrollToBottom}
        />
      )}
      <AnswerAnnouncer room={room} />
      <MessageMenu target={menuTarget} onClose={() => setMenuTarget(undefined)} />
    </div>
  );
}

function toMenuTarget(row: Row): Pick<MessageTarget, 'text' | 'isMarkdown'> | undefined {
  if (row.kind === 'card') return { text: row.card.fallbackText, isMarkdown: false };
  if (row.kind === 'user' || row.kind === 'answer') {
    return { text: row.text, isMarkdown: row.kind === 'answer' };
  }
  return undefined;
}

const firstSeq = (rows: readonly Row[]) => rows.find(({ seq }) => seq !== undefined)?.seq ?? 0;

/** 저장된 내용이 없는 방의 대화를 받는 동안 말풍선 모양의 자리를 보여 줍니다. */
function LoadingMessages() {
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-end gap-4 overflow-hidden px-4 pb-3 compact:mx-auto compact:w-full compact:max-w-190 compact:px-5">
      <output className="sr-only">{tr('대화를 불러오는 중', 'Loading the chat')}</output>
      {['w-3/5 self-end h-11', 'h-32', 'w-2/5 self-end h-11', 'h-20'].map((shape) => (
        <Skeleton key={shape} className={`rounded-card ${shape}`} />
      ))}
    </div>
  );
}
