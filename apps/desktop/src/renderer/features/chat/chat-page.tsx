import {
  type AttachmentDrafts,
  type ChatActions,
  ChatActionsContext,
  currentStatus,
  type DraftAttachment,
  errorMessage,
  isActiveStatus,
  MessageList,
  planTemplate,
  type RowFocus,
  roomStatuses,
  sendDraft,
  useNewChatChoice,
  useStop,
} from '@tethercat/chat';
import type { RoomSession, SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { FileRef, Template } from '@tethercat/protocol';
import { cn, Mascot, useToast } from '@tethercat/ui';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { desktop, unwrap } from '../../lib/desktop.js';
import { shortcutText } from '../../lib/shortcut.js';
import type { RoomDialogView } from '../rooms/index.js';
import { TemplatePicker } from '../templates/index.js';
import { ApprovalGuard } from './approval-guard.js';
import { ChatComposer, type ComposerHandle } from './chat-composer.js';
import { chatTexts } from './chat-texts.js';
import { FileDialog } from './file-dialog.js';
import { FileDrop } from './file-drop.js';
import { MessageMenu } from './message-menu.js';
import { NewChatChoices } from './new-chat-choices.js';
import { NoteDialog } from './note-dialog.js';
import { ProblemBanner } from './problem-banner.js';
import { RoomHeader } from './room-header.js';
import { type OpenedRun, RunPanel } from './run-panel.js';

/** 아직 방이 없는 새 채팅에서 쓰던 글을 보관하는 이름입니다. */
export const NEW_CHAT_DRAFT = 'new';

/** 글은 760px을 넘지 않고, 창이 넓어지면 가운데에 놓입니다. */
const columnClass = 'mx-auto w-full max-w-190 px-5';

export interface ChatPageProps {
  state: AppState;
  client: SyncClient;
  attachments: AttachmentDrafts;
  session: RoomSession;
  /** 이 방에서 쓰던 글입니다. 늦게 나타나지 않도록 화면을 열기 전에 읽어 둡니다. */
  initialDraft: string;
  /** 검색에서 고른 메시지입니다. 그 자리부터 보여 줍니다. */
  focus: RowFocus | undefined;
  onOpenRoom: (roomId: string) => void;
  onOpenDialog: (roomId: string, view: RoomDialogView) => void;
}

export function ChatPage({
  state: appState,
  client,
  attachments,
  session,
  initialDraft,
  focus,
  onOpenRoom,
  onOpenDialog,
}: ChatPageProps) {
  const { roomId } = session;
  const { platform } = appState.app;
  const { snapshot, synced: isOnline } = useSyncExternalStore(client.subscribe, client.getState);
  // 쓰는 중인 글자마다 화면 전체를 다시 그리지 않도록 저장된 대화만 봅니다.
  const room = useSyncExternalStore(session.subscribe, () => session.getView().room);
  const queued = useSyncExternalStore(client.outbox.subscribe, client.outbox.getMessages);
  const [isPickingTemplate, setIsPickingTemplate] = useState(false);
  const [openedFile, setOpenedFile] = useState<FileRef>();
  const [openedRun, setOpenedRun] = useState<OpenedRun>();
  const [choice, setChoice] = useNewChatChoice(
    snapshot?.workspaces ?? [],
    snapshot?.connectors ?? [],
  );
  const composer = useRef<ComposerHandle>(null);
  const toast = useToast();
  const report = useCallback(
    (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' }),
    [toast],
  );

  const summary = snapshot?.rooms.find(({ id }) => id === roomId);
  const status = currentStatus(room, summary);
  const isActive = isActiveStatus(status);
  const waiting = queued.filter((message) => message.roomId === roomId);
  const isNew = !summary && room.items.length === 0 && waiting.length === 0;
  const [stopping, stop] = useStop(client, roomId, room, report);

  const actions = useMemo(
    (): ChatActions => ({
      roomId,
      client,
      appName,
      keepsScrollPosition: true,
      canEnterSecrets: true,
      openLink: (url) => void unwrap(desktop.openLink({ url })).catch(report),
      copy: {
        getLabel: (target) => tr(`${target} 복사`, `Copy ${target}`),
        copiedLabel: tr('복사했습니다', 'Copied'),
        onCopy: async (text) => {
          try {
            await navigator.clipboard.writeText(text);
            return true;
          } catch {
            toast({ title: tr('복사하지 못했습니다.', 'Couldn’t copy.'), tone: 'danger' });
            return false;
          }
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
      openRoom: onOpenRoom,
      openFile: setOpenedFile,
      openRun: (id, tab = 'process') =>
        setOpenedRun((previous) => ({ id, tab, count: (previous?.count ?? 0) + 1 })),
      texts: chatTexts(platform),
      ApprovalFrame: ApprovalGuard,
      NoteInput: NoteDialog,
    }),
    [roomId, client, platform, report, toast, onOpenRoom],
  );

  const send = (text: string, delivery: 'next' | 'now', drafts: readonly DraftAttachment[]) =>
    sendDraft({
      client,
      roomId,
      isOnPc: summary !== undefined,
      choice,
      text,
      delivery,
      drafts,
    });

  /** 입력창에 넣기만 하고, 함께 쓸 폴더와 연동을 맞춥니다. */
  const applyTemplate = (template: Template, text: string) => {
    composer.current?.put(text, []);
    const plan = planTemplate(template, { snapshot, choice, room: summary });
    if (isNew) {
      setChoice(plan.choice);
      return;
    }
    if (!summary) return;
    if (plan.connectorIds) {
      client.updateRoom(roomId, { connectorIds: plan.connectorIds }).catch(report);
    }
    if (plan.otherFolder !== undefined) {
      toast({
        title: tr(
          `'${plan.otherFolder}' 폴더에서 쓰는 지시예요`,
          `This request is for the folder “${plan.otherFolder}”`,
        ),
        description: tr(
          '이 채팅의 폴더는 바꿀 수 없어요. 새 채팅에서 쓰면 그 폴더로 시작해요.',
          'This chat’s folder can’t be changed. Use the request in a new chat to start in that folder.',
        ),
      });
    }
  };

  const isPanelOpen = openedRun !== undefined;
  useEffect(() => {
    if (!isPanelOpen) return undefined;
    const close = (event: KeyboardEvent) => {
      // 위에 열린 메뉴나 대화상자가 먼저 닫히면 여기까지 오지 않은 것으로 봅니다.
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      setOpenedRun(undefined);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [isPanelOpen]);

  const lastRunId = Object.values(room.runs).at(-1)?.id;
  const folder = snapshot?.workspaces.find(({ id }) => id === summary?.workspaceId)?.name;

  return (
    <ChatActionsContext value={actions}>
      <FileDrop onDrop={(files) => composer.current?.attach(files)}>
        {!isNew && (
          <RoomHeader
            client={client}
            title={summary?.title ?? tr('새 채팅', 'New chat')}
            folder={folder}
            statusText={roomStatuses[status].text}
            room={summary}
            details={
              lastRunId === undefined
                ? undefined
                : {
                    isOpen: isPanelOpen,
                    onToggle: () =>
                      isPanelOpen ? setOpenedRun(undefined) : actions.openRun(lastRunId),
                  }
            }
            onOpenDialog={onOpenDialog}
          />
        )}
        <div className={cn(isNew && 'pt-4')}>
          <ProblemBanner state={appState} />
        </div>
        {/* 첫 메시지를 보내 배치가 바뀌어도 입력창은 같은 것을 계속 씁니다. */}
        <div className={cn('flex min-h-0 flex-1 flex-col', isNew && 'overflow-y-auto')}>
          {isNew ? (
            <div className={cn(columnClass, 'mt-auto flex flex-col items-center gap-1 pt-6 pb-5')}>
              <Mascot pose="hello" size={132} />
              <h1 className="text-center text-display font-bold">
                {tr('무엇을 도와드릴까요?', 'What can I do for you?')}
              </h1>
            </div>
          ) : (
            <MessageList
              client={client}
              session={session}
              focus={focus}
              status={status}
              isOnline={isOnline}
              isPaused={snapshot?.pc.paused === true}
              MessageMenu={MessageMenu}
            />
          )}
          <div className={cn(columnClass, isNew ? 'mb-auto pb-20' : 'pb-4')}>
            <ChatComposer
              ref={composer}
              client={client}
              attachments={attachments}
              draftKey={isNew ? NEW_CHAT_DRAFT : roomId}
              initialDraft={initialDraft}
              onSend={send}
              report={report}
              sendNowKey={shortcutText(platform, 'Enter')}
              onPickTemplate={() => setIsPickingTemplate(true)}
              run={isOnline && isActive ? { stopping, onStop: stop } : undefined}
              above={
                isNew && (
                  <NewChatChoices
                    workspaces={snapshot?.workspaces ?? []}
                    connectors={snapshot?.connectors ?? []}
                    choice={choice}
                    onChange={setChoice}
                  />
                )
              }
            />
          </div>
        </div>
      </FileDrop>
      <RunPanel
        room={room}
        opened={openedRun}
        isOnline={isOnline}
        isActive={isActive}
        onClose={() => setOpenedRun(undefined)}
      />
      <TemplatePicker
        client={client}
        isOpen={isPickingTemplate}
        onClose={() => setIsPickingTemplate(false)}
        onUse={applyTemplate}
      />
      <FileDialog file={openedFile} onClose={() => setOpenedFile(undefined)} />
    </ChatActionsContext>
  );
}
