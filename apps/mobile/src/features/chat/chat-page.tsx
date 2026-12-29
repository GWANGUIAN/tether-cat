import { ArrowLeftIcon, DotsThreeVerticalIcon } from '@phosphor-icons/react';
import {
  type ChatActions,
  ChatActionsContext,
  currentStatus,
  errorMessage,
  isActiveStatus,
  MessageList,
  type RowFocus,
  type RunTab,
} from '@tethercat/chat';
import type { RoomSession, SyncClient } from '@tethercat/client';
import type { FileRef, RoomState, Template } from '@tethercat/protocol';
import { ChatHeader, IconButton, useToast } from '@tethercat/ui';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { appName } from '../../lib/app-name.js';
import { useBack } from '../../lib/back-stack.js';
import { usePlatform } from '../../lib/platform-context.js';
import { useSecretInput } from '../../lib/secret-input.js';
import { type AttachmentDrafts, type DraftAttachment, toOutgoing } from '../attachments/index.js';
import { ConnectionBanner, type ConnectionSummary } from '../connection/index.js';
import { useNotifications } from '../notifications/index.js';
import { RoomActionsSheet } from '../rooms/index.js';
import { TemplatePicker } from '../templates/index.js';
import { ChatComposer, type ComposerHandle } from './chat-composer.js';
import { FileSheet } from './files/file-sheet.js';
import { headerStatus } from './header-status.js';
import { MessageMenu } from './message-menu.js';
import { NewChatChips } from './new-chat-chips.js';
import { toRoomOptions, useNewChatChoice } from './new-chat-options.js';
import { NoteSheet } from './note-sheet.js';
import { RunSheet } from './run-sheet.js';

/** 아직 방이 없는 새 채팅에서 쓰던 글을 보관하는 이름입니다. */
export const NEW_CHAT_DRAFT = 'new';

export interface ChatPageProps {
  client: SyncClient;
  attachments: AttachmentDrafts;
  session: RoomSession;
  /** 이 방에서 쓰던 글입니다. 늦게 나타나지 않도록 화면을 열기 전에 읽어 둡니다. */
  initialDraft: string;
  /** 누른 알림의 승인 요청이나 작업입니다. 그 자리부터 보여 줍니다. */
  focus: RowFocus | undefined;
  connection: ConnectionSummary;
  onBack: () => void;
  /** 다른 채팅으로 바꿉니다. */
  onOpenRoom: (roomId: string) => void;
}

export function ChatPage({
  client,
  attachments,
  session,
  initialDraft,
  focus,
  connection,
  onBack,
  onOpenRoom,
}: ChatPageProps) {
  const { roomId } = session;
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  // 쓰는 중인 글자마다 화면 전체를 다시 그리지 않도록 저장된 대화만 봅니다.
  const room = useSyncExternalStore(session.subscribe, () => session.getView().room);
  const queued = useSyncExternalStore(client.outbox.subscribe, client.outbox.getMessages);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPickingTemplate, setIsPickingTemplate] = useState(false);
  const [openedFile, setOpenedFile] = useState<FileRef>();
  const [openedRun, setOpenedRun] = useState<{ id: string; tab: RunTab }>();
  const [choice, setChoice] = useNewChatChoice(
    snapshot?.workspaces ?? [],
    snapshot?.connectors ?? [],
  );
  const toast = useToast();
  const [, notifications] = useNotifications();
  useBack(true, onBack);

  const report = useCallback(
    (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' }),
    [toast],
  );
  const summary = snapshot?.rooms.find(({ id }) => id === roomId);
  const status = currentStatus(room, summary);
  const waiting = queued.filter((message) => message.roomId === roomId);
  const isNew = !summary && room.items.length === 0 && waiting.length === 0;

  const send = async (
    text: string,
    delivery: 'next' | 'now',
    drafts: readonly DraftAttachment[],
  ) => {
    // PC에 방이 생긴 것을 확인할 때까지는 방을 만드는 데 필요한 것도 함께 보관합니다.
    const newRoom = waiting.find((message) => message.newRoom)?.newRoom ?? toRoomOptions(choice);
    const outgoing = toOutgoing(drafts);
    await client.outbox.add(
      {
        roomId,
        text,
        delivery,
        ...(!summary && { newRoom }),
        ...(outgoing.attachments.length > 0 && { attachments: outgoing.attachments }),
      },
      outgoing.files,
    );
    notifications.askOnce();
  };

  const platform = usePlatform();
  const { enabled: canEnterSecrets } = useSecretInput();
  const composer = useRef<ComposerHandle>(null);
  const actions = useMemo(
    (): ChatActions => ({
      roomId,
      client,
      appName,
      keepsScrollPosition: platform.keepsScrollPosition,
      canEnterSecrets,
      openLink: platform.openLink,
      copy: {
        getLabel: (target) => `${target} 복사`,
        copiedLabel: '복사했습니다',
        onCopy: async (text) => {
          const isCopied = await platform.copyText(text);
          if (!isCopied) toast({ title: '복사하지 못했습니다.', tone: 'danger' });
          return isCopied;
        },
      },
      report,
      sendText: (text, files = []) =>
        void client.outbox
          .add({
            roomId,
            text,
            delivery: 'next',
            ...(files.length > 0 && { attachments: [...files] }),
          })
          .catch(report),
      putInComposer: (text, files) => composer.current?.put(text, files),
      fork: (messageId) => client.forkRoom(roomId, messageId),
      openRoom: (id) => {
        session.close();
        onOpenRoom(id);
      },
      openFile: setOpenedFile,
      openRun: (id, tab = 'process') => setOpenedRun({ id, tab }),
      NoteInput: NoteSheet,
    }),
    [roomId, client, session, platform, canEnterSecrets, report, toast, onOpenRoom, composer],
  );

  /** 입력창에 넣기만 하고, 함께 쓸 폴더와 연동을 맞춥니다. */
  const applyTemplate = ({ workspaceId, connectorIds }: Template, text: string) => {
    composer.current?.put(text, []);
    const connected = (snapshot?.connectors ?? []).filter(({ status: s }) => s !== 'disconnected');
    const wanted = connected.map(({ id }) => id).filter((id) => connectorIds.includes(id));
    const folder = snapshot?.workspaces.find(({ id }) => id === workspaceId);
    if (isNew) {
      setChoice({
        ...choice,
        connectorIds: [...new Set([...choice.connectorIds, ...wanted])],
        ...(folder && { workspaceId: folder.id }),
      });
      return;
    }
    if (!summary) return;
    const merged = [...new Set([...summary.connectorIds, ...wanted])];
    if (merged.length > summary.connectorIds.length) {
      client.updateRoom(roomId, { connectorIds: merged }).catch(report);
    }
    if (folder && folder.id !== summary.workspaceId) {
      toast({
        title: `'${folder.name}' 폴더에서 쓰는 지시예요`,
        description: '이 채팅의 폴더는 바꿀 수 없어요. 새 채팅에서 쓰면 그 폴더로 시작해요.',
      });
    }
  };

  const [stopping, stop] = useStop(client, roomId, room, report);
  const isOnline = synced && connection.status === 'online';
  const header = headerStatus(status, connection);

  return (
    <ChatActionsContext value={actions}>
      <main className="flex h-dvh flex-col bg-bg">
        <ChatHeader
          title={summary?.title ?? '새 채팅'}
          state={header.state}
          statusText={header.text}
          leading={
            <IconButton label="뒤로" icon={<ArrowLeftIcon weight="bold" />} onClick={onBack} />
          }
          trailing={
            summary && (
              <IconButton
                label="더 보기"
                icon={<DotsThreeVerticalIcon weight="bold" />}
                onClick={() => setIsMenuOpen(true)}
              />
            )
          }
        />
        <ConnectionBanner summary={connection} />
        <MessageList
          client={client}
          session={session}
          focus={focus}
          status={status}
          isOnline={isOnline}
          isPaused={snapshot?.pc.paused === true}
          MessageMenu={MessageMenu}
        />
        <ChatComposer
          ref={composer}
          client={client}
          attachments={attachments}
          draftKey={isNew ? NEW_CHAT_DRAFT : roomId}
          initialDraft={initialDraft}
          onSend={send}
          report={report}
          onPickTemplate={() => setIsPickingTemplate(true)}
          run={isOnline && isActiveStatus(status) ? { stopping, onStop: stop } : undefined}
          above={
            isNew && (
              <NewChatChips
                workspaces={snapshot?.workspaces ?? []}
                connectors={snapshot?.connectors ?? []}
                choice={choice}
                onChange={setChoice}
              />
            )
          }
        />
        <TemplatePicker
          client={client}
          isOpen={isPickingTemplate}
          onClose={() => setIsPickingTemplate(false)}
          onUse={applyTemplate}
        />
        <RunSheet
          room={room}
          opened={openedRun}
          isOnline={isOnline}
          isActive={isActiveStatus(status)}
          onClose={() => setOpenedRun(undefined)}
        />
        <FileSheet file={openedFile} onClose={() => setOpenedFile(undefined)} />
        <RoomActionsSheet
          client={client}
          room={isMenuOpen ? summary : undefined}
          onClose={() => setIsMenuOpen(false)}
          onArchived={onBack}
        />
      </main>
    </ChatActionsContext>
  );
}

/** 누른 즉시 "중단하는 중"으로 바꾸고, 그 실행이 끝날 때까지 유지합니다. */
function useStop(
  client: SyncClient,
  roomId: string,
  room: RoomState,
  report: (error: unknown) => void,
): [stopping: boolean, stop: () => void] {
  const runId = Object.values(room.runs).findLast(({ status }) => status === 'running')?.id;
  const [target, setTarget] = useState<{ runId: string | undefined }>();
  const stop = () => {
    setTarget({ runId });
    client.interrupt(roomId, runId).then(
      // 기다리던 실행은 ID가 없어 끝났는지 이벤트로 가릴 수 없습니다.
      () => runId === undefined && setTarget(undefined),
      (error: unknown) => {
        setTarget(undefined);
        report(error);
      },
    );
  };
  return [target !== undefined && target.runId === runId, stop];
}
