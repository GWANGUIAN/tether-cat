import {
  ConnectorSwitches,
  deviceTimeZone,
  errorMessage,
  exportFileName,
  permissionOptionsFor,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import type { RoomSummary } from '@tethercat/protocol';
import { Button, Dialog, DialogContent, RadioGroup, TextField, useToast } from '@tethercat/ui';
import { type ReactNode, type SubmitEvent, useState, useSyncExternalStore } from 'react';
import { desktop } from '../../lib/desktop.js';
import { useSave } from '../../lib/save-file.js';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';
import type { RoomDialogView } from './room-menu.js';
import { t } from '../../../messages/index.js';

const MAX_TITLE_LENGTH = 60;

const titles: Record<RoomDialogView, string> = {
  rename: t('rooms.rename'),
  permission: t('rooms.permission'),
  connectors: t('rooms.connectors'),
  export: t('rooms.export-chat'),
  delete: t('rooms.delete-this-chat'),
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
        <DialogContent title={titles[opened.view]} closeLabel={t('rooms.close')} {...guard}>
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
    case 'permission': {
      const permissionOptions = permissionOptionsFor(snapshot?.pc);
      return (
        <RadioGroup
          label={t('rooms.permission')}
          hideLabel
          options={permissionOptions}
          value={room.permissionMode}
          onValueChange={(value) => {
            const mode = permissionOptions.find((option) => option.value === value)?.value;
            if (mode) client.updateRoom(room.id, { permissionMode: mode }).catch(report);
          }}
        />
      );
    }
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
            toast({ title: t('rooms.deleted'), description: room.title });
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
        label={t('rooms.chat-name')}
        value={text}
        maxLength={MAX_TITLE_LENGTH}
        onChange={(event) => setText(event.target.value)}
        {...(error !== undefined && { error })}
      />
      <Button type="submit" block loading={isPending} disabled={text.trim() === ''}>
        {t('rooms.save')}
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
      <p className="text-label text-text-muted">{t('rooms.saves-chat-as-markdown-file')}</p>
      <ErrorText>{error}</ErrorText>
      <Button block loading={isPending} onClick={run}>
        {t('rooms.save-as-file')}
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
        {t('rooms.chat-and-its-attachments')}
        {folder === undefined
          ? t('rooms.files-used-only')
          : t('rooms.files-in-working-folder', { folder })}
      </p>
      <ErrorText>{error}</ErrorText>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('rooms.cancel')}
        </Button>
        <Button variant="danger" loading={isPending} onClick={run}>
          {t('rooms.delete')}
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
