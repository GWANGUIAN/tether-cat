import {
  ArchiveIcon,
  BellIcon,
  BellSlashIcon,
  ExportIcon,
  PencilSimpleIcon,
  PlugsIcon,
  PushPinIcon,
  PushPinSlashIcon,
  ShieldCheckIcon,
  TrashIcon,
  TrayArrowUpIcon,
} from '@phosphor-icons/react';
import {
  ConnectorSwitches,
  ContextUsage,
  errorMessage,
  permissionLabel,
  permissionOptionsFor,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import type { RoomSummary } from '@tethercat/protocol';
import {
  Button,
  List,
  ListItem,
  RadioGroup,
  Sheet,
  SheetContent,
  TextField,
  useToast,
} from '@tethercat/ui';
import { type SubmitEvent, useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { useNotifications } from '../notifications/index.js';
import { ExportForm } from './export-form.js';
import { t } from '../../messages/index.js';

const MAX_TITLE_LENGTH = 60;

export interface RoomActionsSheetProps {
  client: SyncClient;
  /** 있으면 열립니다. */
  room: RoomSummary | undefined;
  onClose: () => void;
  onArchived?: () => void;
}

type View = 'menu' | 'rename' | 'permission' | 'connectors' | 'export' | 'delete';

/** 채팅방의 이름, 고정, 권한, 연동을 바꾸거나, 보관하거나, 삭제합니다. */
export function RoomActionsSheet({ client, room, onClose, onArchived }: RoomActionsSheetProps) {
  const [view, setView] = useState<View>('menu');
  const [{ preferences, permission, mutedRoomIds }, notifications] = useNotifications();
  const canMute = preferences.isEnabled && permission === 'granted';
  const isMuted = room !== undefined && mutedRoomIds.includes(room.id);
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const connectors = snapshot?.connectors ?? [];
  const toast = useToast();
  const report = (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' });
  const close = () => {
    setView('menu');
    onClose();
  };
  useBack(room !== undefined, close);

  const permissionOptions = permissionOptionsFor(snapshot?.pc);
  /** 고르면 바로 닫고, 바꾸지 못했으면 알립니다. */
  const change = (changes: Parameters<SyncClient['updateRoom']>[1]) => {
    close();
    if (room) client.updateRoom(room.id, changes).catch(report);
  };
  const archive = async ({ id, title }: RoomSummary) => {
    close();
    try {
      await client.updateRoom(id, { archived: true });
    } catch (error) {
      report(error);
      return;
    }
    onArchived?.();
    toast({
      title: t('rooms.archived'),
      description: title,
      action: {
        label: t('rooms.undo'),
        onSelect: () => void client.updateRoom(id, { archived: false }).catch(report),
      },
    });
  };

  return (
    <Sheet open={room !== undefined} onOpenChange={(open) => !open && close()}>
      {room && (
        <SheetContent title={titles[view] ?? room.title} closeLabel={t('rooms.close')}>
          {view === 'permission' && (
            <RadioGroup
              label={t('rooms.permission')}
              hideLabel
              options={permissionOptions}
              value={room.permissionMode}
              onValueChange={(value) => {
                const mode = permissionOptions.find((option) => option.value === value)?.value;
                change({ ...(mode && { permissionMode: mode }) });
              }}
            />
          )}
          {view === 'rename' && (
            <RenameForm
              title={room.title}
              onSave={async (title) => {
                await client.updateRoom(room.id, { title });
                close();
              }}
            />
          )}
          {view === 'connectors' && (
            <ConnectorSwitches
              connectors={connectors}
              selected={room.connectorIds}
              onChange={(connectorIds) =>
                void client.updateRoom(room.id, { connectorIds }).catch(report)
              }
            />
          )}
          {view === 'export' && <ExportForm client={client} room={room} onDone={close} />}
          {view === 'delete' && (
            <DeleteForm
              folder={snapshot?.workspaces.find(({ id }) => id === room.workspaceId)?.name}
              onCancel={() => setView('menu')}
              onDelete={async () => {
                await client.deleteRoom(room.id);
                close();
                toast({ title: t('rooms.deleted'), description: room.title });
              }}
            />
          )}
          {view === 'menu' && room.contextPercent !== undefined && (
            <ContextUsage percent={room.contextPercent} />
          )}
          {view === 'menu' && (
            <List aria-label={t('rooms.chat-actions')}>
              <ListItem
                title={t('rooms.rename')}
                leading={<PencilSimpleIcon aria-hidden className="size-6" />}
                onSelect={() => setView('rename')}
              />
              <ListItem
                title={room.pinned ? t('rooms.unpin') : t('rooms.pin-to-top')}
                leading={
                  room.pinned ? (
                    <PushPinSlashIcon aria-hidden className="size-6" />
                  ) : (
                    <PushPinIcon aria-hidden className="size-6" />
                  )
                }
                onSelect={() => change({ pinned: !room.pinned })}
              />
              <ListItem
                title={t('rooms.permission')}
                description={permissionLabel(room.permissionMode)}
                leading={<ShieldCheckIcon aria-hidden className="size-6" />}
                onSelect={() => setView('permission')}
              />
              {canMute && (
                <ListItem
                  title={
                    isMuted ? t('rooms.turn-on-notifications') : t('rooms.turn-off-notifications')
                  }
                  leading={
                    isMuted ? (
                      <BellIcon aria-hidden className="size-6" />
                    ) : (
                      <BellSlashIcon aria-hidden className="size-6" />
                    )
                  }
                  onSelect={() => {
                    close();
                    notifications.setRoomMuted(client, room.id, !isMuted);
                  }}
                />
              )}
              {connectors.length > 0 && (
                <ListItem
                  title={t('rooms.connectors')}
                  description={
                    connectors
                      .filter(({ id }) => room.connectorIds.includes(id))
                      .map(({ name }) => name)
                      .join(', ') || t('rooms.no-connectors-on')
                  }
                  leading={<PlugsIcon aria-hidden className="size-6" />}
                  onSelect={() => setView('connectors')}
                />
              )}
              <ListItem
                title={t('rooms.export-chat')}
                description={t('rooms.saves-as-markdown-file')}
                leading={<ExportIcon aria-hidden className="size-6" />}
                onSelect={() => setView('export')}
              />
              {room.archived ? (
                <ListItem
                  title={t('rooms.unarchive')}
                  leading={<TrayArrowUpIcon aria-hidden className="size-6" />}
                  onSelect={() => change({ archived: false })}
                />
              ) : (
                <ListItem
                  title={t('rooms.archive')}
                  description={t('rooms.hides-it-from-list')}
                  leading={<ArchiveIcon aria-hidden className="size-6" />}
                  onSelect={() => void archive(room)}
                />
              )}
              <ListItem
                title={<span className="text-danger-strong">{t('rooms.delete')}</span>}
                leading={<TrashIcon aria-hidden className="size-6 text-danger-strong" />}
                onSelect={() => setView('delete')}
              />
            </List>
          )}
        </SheetContent>
      )}
    </Sheet>
  );
}

const titles: Partial<Record<View, string>> = {
  rename: t('rooms.rename'),
  permission: t('rooms.permission'),
  connectors: t('rooms.connectors'),
  export: t('rooms.export-chat'),
  delete: t('rooms.delete-this-chat'),
};

function DeleteForm({
  folder,
  onCancel,
  onDelete,
}: {
  /** PC에 등록한 작업 폴더의 이름입니다. */
  folder: string | undefined;
  onCancel: () => void;
  onDelete: () => Promise<void>;
}) {
  const [error, setError] = useState<string>();
  const [isDeleting, setIsDeleting] = useState(false);
  const remove = async () => {
    setIsDeleting(true);
    setError(undefined);
    try {
      await onDelete();
    } catch (reason) {
      setError(errorMessage(reason));
      setIsDeleting(false);
    }
  };
  return (
    <div className="flex flex-col gap-4 pb-2">
      <p className="text-body">
        {t('rooms.chat-and-its-attachments')}
        {folder === undefined
          ? t('rooms.files-used-only')
          : t('rooms.files-in-working-folder', { folder })}
      </p>
      {error !== undefined && (
        <p role="alert" className="text-label text-danger-strong">
          {error}
        </p>
      )}
      <div className="flex gap-2 *:flex-1">
        <Button variant="secondary" onClick={onCancel}>
          {t('rooms.cancel')}
        </Button>
        <Button variant="danger" loading={isDeleting} onClick={() => void remove()}>
          {t('rooms.delete')}
        </Button>
      </div>
    </div>
  );
}

function RenameForm({
  title,
  onSave,
}: {
  title: string;
  onSave: (title: string) => Promise<void>;
}) {
  const [text, setText] = useState(title);
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError(undefined);
    try {
      await onSave(text.trim());
    } catch (reason) {
      setError(errorMessage(reason));
      setIsSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-4 pb-2" onSubmit={(event) => void save(event)}>
      <TextField
        label={t('rooms.chat-name')}
        value={text}
        maxLength={MAX_TITLE_LENGTH}
        enterKeyHint="done"
        onChange={(event) => setText(event.target.value)}
        {...(error !== undefined && { error })}
      />
      <Button type="submit" block loading={isSaving} disabled={text.trim() === ''}>
        {t('rooms.save')}
      </Button>
    </form>
  );
}
