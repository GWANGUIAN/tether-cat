import { ArrowLeftIcon } from '@phosphor-icons/react';
import type { RoomSession, SyncClient } from '@tethercat/client';
import type { RoomStatus } from '@tethercat/protocol';
import { ChatHeader, Composer, IconButton, type MascotState, useToast } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { errorMessage } from '../../lib/errors.js';
import type { ConnectionSummary } from '../connection/index.js';
import { composerLabels } from './labels.js';
import { MessageList } from './message-list.js';
import { useDraft } from './use-draft.js';

const statuses: Record<RoomStatus, { state: MascotState; text: string }> = {
  idle: { state: 'idle', text: '대기 중' },
  queued: { state: 'thinking', text: '순서를 기다리는 중' },
  running: { state: 'working', text: '작업 중' },
  waiting: { state: 'waiting', text: '확인을 기다리는 중' },
  done: { state: 'done', text: '작업을 마쳤어요' },
  failed: { state: 'error', text: '작업하지 못했어요' },
  interrupted: { state: 'idle', text: '작업을 중단했어요' },
};

const activeStatuses: ReadonlySet<RoomStatus> = new Set(['queued', 'running', 'waiting']);

export interface ChatPageProps {
  client: SyncClient;
  session: RoomSession;
  connection: ConnectionSummary;
  onBack: () => void;
}

/** 글을 주고받는 간단한 채팅입니다. 카드와 승인은 S09부터 더합니다. */
export function ChatPage({ client, session, connection, onBack }: ChatPageProps) {
  const { roomId } = session;
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const summary = snapshot?.rooms.find(({ id }) => id === roomId);
  const [draft, setDraft] = useDraft(client, roomId);
  const [stopping, setStopping] = useState(false);
  const toast = useToast();
  useBack(true, onBack);

  const report = (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' });

  const send = async (delivery: 'next' | 'now') => {
    const text = draft.trim();
    if (text === '') return;
    setDraft('');
    try {
      await client.outbox.add({ roomId, text, delivery });
    } catch (error) {
      setDraft(text);
      report(error);
    }
  };

  const stop = async () => {
    setStopping(true);
    try {
      await client.interrupt(roomId);
    } catch (error) {
      report(error);
    } finally {
      setStopping(false);
    }
  };

  // 중계 서버와 이어져 있어도 PC가 꺼졌으면 작업 상태 대신 그 이유를 보입니다.
  const isOnline = connection.status === 'online';
  const isActive = isOnline && summary !== undefined && activeStatuses.has(summary.status);
  const status = isOnline
    ? statuses[summary?.status ?? 'idle']
    : ({ state: 'offline', text: connection.text } as const);

  return (
    <main className="flex h-dvh flex-col">
      <ChatHeader
        title={summary?.title ?? '새 채팅'}
        state={status.state}
        statusText={status.text}
        leading={
          <IconButton label="뒤로" icon={<ArrowLeftIcon weight="bold" />} onClick={onBack} />
        }
      />
      <MessageList client={client} session={session} synced={synced} />
      <Composer
        className="px-3 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]"
        value={draft}
        onValueChange={setDraft}
        onSend={() => void send('next')}
        labels={composerLabels}
        run={
          isActive
            ? { stopping, onStop: () => void stop(), onSendNow: () => void send('now') }
            : undefined
        }
        hint={
          isOnline || connection.status === 'connecting'
            ? undefined
            : { kind: 'offline', text: '지금 보내면 폰에 두었다가 연결되면 보냅니다.' }
        }
      />
    </main>
  );
}
