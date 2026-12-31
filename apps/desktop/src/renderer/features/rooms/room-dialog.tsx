import {
  ConnectorSwitches,
  deviceTimeZone,
  errorMessage,
  exportFileName,
  permissionOptions,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { RoomSummary } from '@tethercat/protocol';
import { Button, Dialog, DialogContent, RadioGroup, TextField, useToast } from '@tethercat/ui';
import { type ReactNode, type SubmitEvent, useState, useSyncExternalStore } from 'react';
import { desktop } from '../../lib/desktop.js';
import { useSave } from '../../lib/save-file.js';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';
import type { RoomDialogView } from './room-menu.js';

const MAX_TITLE_LENGTH = 60;

const titles: Record<RoomDialogView, string> = {
  rename: tr('이름 바꾸기', 'Rename'),
  permission: tr('권한', 'Permission'),
  connectors: tr('연동', 'Connectors'),
  export: tr('대화 내보내기', 'Export chat'),
  delete: tr('이 채팅을 삭제할까요?', 'Delete this chat?'),
};

export interface RoomDialogProps {
  client: SyncClient;
  /** 삭제된 방이면 닫힙니다. */
  opened: { roomId: string; view: RoomDialogView } | undefined;
  onClose: () => void;
}

/** 채팅방 메뉴에서 고른 일을 하는 대화상자입니다. */
export function RoomDialog({ client, opened, onClose }: RoomDialogProps) {
  const guard = useUnsavedGuard();
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const room = snapshot?.rooms.find(({ id }) => id === opened?.roomId);
  return (
    <Dialog open={room !== undefined} onOpenChange={(open) => !open && onClose()}>
      {opened && room && (
        <DialogContent title={titles[opened.view]} closeLabel={tr('닫기', 'Close')} {...guard}>
          <Body client={client} room={room} view={opened.view} onClose={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function Body({
  client,
  room,
  view,
  onClose,
}: {
  client: SyncClient;
  room: RoomSummary;
  view: RoomDialogView;
  onClose: () => void;
}): ReactNode {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const toast = useToast();
  const report = (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' });
  switch (view) {
    case 'rename':
      return (
        <RenameForm
          title={room.title}
          onSave={async (title) => {
            await client.updateRoom(room.id, { title });
            onClose();
          }}
        />
      );
    case 'permission':
      return (
        <RadioGroup
          label={tr('권한', 'Permission')}
          hideLabel
          options={permissionOptions}
          value={room.permissionMode}
          onValueChange={(value) => {
            const mode = permissionOptions.find((option) => option.value === value)?.value;
            if (mode) client.updateRoom(room.id, { permissionMode: mode }).catch(report);
          }}
        />
      );
    case 'connectors':
      return (
        <ConnectorSwitches
          connectors={snapshot?.connectors ?? []}
          selected={room.connectorIds}
          onChange={(connectorIds) =>
            void client.updateRoom(room.id, { connectorIds }).catch(report)
          }
        />
      );
    case 'export':
      return <ExportForm client={client} room={room} onDone={onClose} />;
    case 'delete':
      return (
        <DeleteForm
          folder={snapshot?.workspaces.find(({ id }) => id === room.workspaceId)?.name}
          onCancel={onClose}
          onDelete={async () => {
            await client.deleteRoom(room.id);
            onClose();
            toast({ title: tr('삭제했어요', 'Deleted'), description: room.title });
          }}
        />
      );
  }
}

/** 하는 동안 다시 누르지 못하게 하고, 실패하면 대화상자 안에 이유를 보여 줍니다. */
function useSubmit(submit: () => Promise<void>) {
  const [error, setError] = useState<string>();
  const [isPending, setIsPending] = useState(false);
  const run = async () => {
    setIsPending(true);
    setError(undefined);
    try {
      await submit();
    } catch (reason) {
      setError(errorMessage(reason));
      setIsPending(false);
    }
  };
  return { error, isPending, run: () => void run() };
}

function RenameForm({
  title,
  onSave,
}: {
  title: string;
  onSave: (title: string) => Promise<void>;
}) {
  const [text, setText] = useState(title);
  const { error, isPending, run } = useSubmit(() => onSave(text.trim()));
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault();
        run();
      }}
    >
      <TextField
        label={tr('채팅방 이름', 'Chat name')}
        value={text}
        maxLength={MAX_TITLE_LENGTH}
        onChange={(event) => setText(event.target.value)}
        {...(error !== undefined && { error })}
      />
      <Button type="submit" block loading={isPending} disabled={text.trim() === ''}>
        {tr('저장', 'Save')}
      </Button>
    </form>
  );
}

function ExportForm({
  client,
  room,
  onDone,
}: {
  client: SyncClient;
  room: RoomSummary;
  onDone: () => void;
}) {
  const save = useSave();
  const { error, isPending, run } = useSubmit(async () => {
    const { title, text } = await client.exportRoom(room.id, deviceTimeZone());
    await save(desktop.saveText({ name: exportFileName(title), text }));
    onDone();
  });
  return (
    <div className="flex flex-col gap-4">
      <p className="text-label text-text-muted">
        {tr(
          '대화를 Markdown 파일로 저장해요. 대화에 적힌 개인 정보도 그대로 들어가니 다른 사람에게 보낼 때 확인해 주세요. 첨부 파일은 이름만 적혀요.',
          'Saves the chat as a Markdown file. It includes any personal information in the chat, so check it before sharing. Only the names of attachments are included.',
        )}
      </p>
      <ErrorText>{error}</ErrorText>
      <Button block loading={isPending} onClick={run}>
        {tr('파일로 저장', 'Save as file')}
      </Button>
    </div>
  );
}

function DeleteForm({
  folder,
  onCancel,
  onDelete,
}: {
  /** 등록한 작업 폴더의 이름입니다. */
  folder: string | undefined;
  onCancel: () => void;
  onDelete: () => Promise<void>;
}) {
  const { error, isPending, run } = useSubmit(onDelete);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-body">
        {tr(
          `대화와 첨부 파일이 이 PC와 연결한 폰에서 지워지고 되돌릴 수 없어요. `,
          `The chat and its attachments are deleted from this PC and connected phones. This can’t be undone. `,
        )}
        {folder === undefined
          ? tr(
              '이 채팅에서만 쓰던 파일도 함께 지워져요.',
              'Files used only in this chat are deleted too.',
            )
          : tr(
              `작업 폴더 '${folder}'의 파일은 그대로 남아요.`,
              `Files in the working folder “${folder}” stay.`,
            )}
      </p>
      <ErrorText>{error}</ErrorText>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {tr('취소', 'Cancel')}
        </Button>
        <Button variant="danger" loading={isPending} onClick={run}>
          {tr('삭제', 'Delete')}
        </Button>
      </div>
    </div>
  );
}

function ErrorText({ children }: { children: string | undefined }) {
  if (children === undefined) return null;
  return (
    <p role="alert" className="text-label text-danger-strong">
      {children}
    </p>
  );
}
