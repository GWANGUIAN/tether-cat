import type { RoomSession, SyncClient } from '@tethercat/client';
import {
  EmptyState,
  Markdown,
  Mascot,
  MessageBubble,
  MessageGroup,
  ScrollToBottom,
  Spinner,
} from '@tethercat/ui';
import { useRef, useState, useSyncExternalStore } from 'react';
import { usePlatform } from '../../lib/platform-context.js';
import { markdownLabels } from './labels.js';
import { OlderMessages } from './older-messages.js';
import { TimelineEntry } from './timeline-entry.js';
import { WaitingMessage } from './waiting-message.js';

/** 맨 아래에서 이만큼 벗어나면 되돌아가는 버튼을 보여 줍니다. */
const AWAY_FROM_BOTTOM_PX = 240;

export interface MessageListProps {
  client: SyncClient;
  session: RoomSession;
  synced: boolean;
}

export function MessageList({ client, session, synced }: MessageListProps) {
  const { outbox } = client;
  const { status, room, hasOlder, partialText } = useSyncExternalStore(
    session.subscribe,
    session.getView,
  );
  const messages = useSyncExternalStore(outbox.subscribe, outbox.getMessages);
  const platform = usePlatform();
  const scroller = useRef<HTMLDivElement>(null);
  const [isAway, setIsAway] = useState(false);

  const received = new Set(
    room.items.flatMap((item) => (item.kind === 'user' ? [item.clientMessageId] : [])),
  );
  const waiting = messages.filter((m) => m.roomId === session.roomId && !received.has(m.id));
  const isEmpty = room.items.length === 0 && waiting.length === 0 && partialText === '';

  if (isEmpty) {
    return (
      <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto">
        {status === 'ready' ? (
          <EmptyState
            image={<Mascot pose="hello" size={140} />}
            title="무엇을 도와드릴까요?"
            description="폰에서 적으면 PC가 작업합니다."
          />
        ) : synced ? (
          <Spinner size="lg" label="대화를 불러오는 중" />
        ) : (
          <EmptyState
            image={<Mascot pose="sleeping" size={140} />}
            title="아직 받지 않은 대화예요"
            description="PC와 연결되면 불러옵니다."
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative min-h-0 flex-1">
      {/* 거꾸로 쌓으면 새 글이 와도, 이전 대화를 위에 붙여도 보던 위치가 그대로입니다. */}
      <div
        ref={scroller}
        className="flex h-full flex-col-reverse overflow-y-auto overscroll-contain px-4 py-3"
        onScroll={({ currentTarget }) => setIsAway(-currentTarget.scrollTop > AWAY_FROM_BOTTOM_PX)}
      >
        <div className="flex flex-col gap-4">
          {hasOlder && (
            // 다시 연결되면 실패했던 불러오기를 새로 시작합니다.
            <OlderMessages key={`${room.items[0]?.id} ${synced}`} session={session} />
          )}
          {room.items.map((item) => (
            <TimelineEntry
              key={item.id}
              item={item}
              run={item.kind === 'run' ? room.runs[item.runId] : undefined}
              synced={synced}
            />
          ))}
          {partialText !== '' && (
            <MessageGroup from="assistant" label="TetherCat">
              <MessageBubble from="assistant" streaming>
                <Markdown labels={markdownLabels} onOpenLink={platform.openLink} streaming>
                  {partialText}
                </Markdown>
              </MessageBubble>
            </MessageGroup>
          )}
          {waiting.map((message) => (
            <WaitingMessage key={message.id} message={message} client={client} />
          ))}
        </div>
      </div>
      {isAway && (
        <ScrollToBottom
          label="맨 아래로"
          className="absolute right-4 bottom-3"
          onClick={() => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })}
        />
      )}
    </div>
  );
}
