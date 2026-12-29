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
import { errorMessage } from '../../lib/errors.js';
import { ConnectorSwitches } from '../connectors/index.js';
import { useNotifications } from '../notifications/index.js';
import { ContextUsage } from '../usage/index.js';
import { ExportForm } from './export-form.js';
import { permissionOptions } from './permission-options.js';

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
  const [{ preferences, permission }, notifications] = useNotifications();
  const canMute = preferences.isEnabled && permission === 'granted';
  const isMuted = room !== undefined && preferences.mutedRoomIds.includes(room.id);
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const connectors = snapshot?.connectors ?? [];
  const toast = useToast();
  const report = (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' });
  const close = () => {
    setView('menu');
    onClose();
  };
  useBack(room !== undefined, close);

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
      title: '보관했어요',
      description: title,
      action: {
        label: '되돌리기',
        onSelect: () => void client.updateRoom(id, { archived: false }).catch(report),
      },
    });
  };

  return (
    <Sheet open={room !== undefined} onOpenChange={(open) => !open && close()}>
      {room && (
        <SheetContent title={titles[view] ?? room.title} closeLabel="닫기">
          {view === 'permission' && (
            <RadioGroup
              label="권한"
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
                toast({ title: '삭제했어요', description: room.title });
              }}
            />
          )}
          {view === 'menu' && room.contextPercent !== undefined && (
            <ContextUsage percent={room.contextPercent} />
          )}
          {view === 'menu' && (
            <List aria-label="채팅방으로 할 일">
              <ListItem
                title="이름 바꾸기"
                leading={<PencilSimpleIcon aria-hidden className="size-6" />}
                onSelect={() => setView('rename')}
              />
              <ListItem
                title={room.pinned ? '고정 풀기' : '맨 위에 고정'}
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
                title="권한"
                description={
                  permissionOptions.find(({ value }) => value === room.permissionMode)?.label
                }
                leading={<ShieldCheckIcon aria-hidden className="size-6" />}
                onSelect={() => setView('permission')}
              />
              {canMute && (
                <ListItem
                  title={isMuted ? '이 채팅의 알림 켜기' : '이 채팅의 알림 끄기'}
                  leading={
                    isMuted ? (
                      <BellIcon aria-hidden className="size-6" />
                    ) : (
                      <BellSlashIcon aria-hidden className="size-6" />
                    )
                  }
                  onSelect={() => {
                    close();
                    notifications.setRoomMuted(room.id, !isMuted);
                  }}
                />
              )}
              {connectors.length > 0 && (
                <ListItem
                  title="연동"
                  description={
                    connectors
                      .filter(({ id }) => room.connectorIds.includes(id))
                      .map(({ name }) => name)
                      .join(', ') || '켠 연동이 없어요'
                  }
                  leading={<PlugsIcon aria-hidden className="size-6" />}
                  onSelect={() => setView('connectors')}
                />
              )}
              <ListItem
                title="대화 내보내기"
                description="Markdown 파일로 저장해요"
                leading={<ExportIcon aria-hidden className="size-6" />}
                onSelect={() => setView('export')}
              />
              {room.archived ? (
                <ListItem
                  title="보관함에서 꺼내기"
                  leading={<TrayArrowUpIcon aria-hidden className="size-6" />}
                  onSelect={() => change({ archived: false })}
                />
              ) : (
                <ListItem
                  title="보관"
                  description="목록에서 숨기고 대화는 PC에 남겨 둬요"
                  leading={<ArchiveIcon aria-hidden className="size-6" />}
                  onSelect={() => void archive(room)}
                />
              )}
              <ListItem
                title={<span className="text-danger-strong">삭제</span>}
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
  rename: '이름 바꾸기',
  permission: '권한',
  connectors: '연동',
  export: '대화 내보내기',
  delete: '이 채팅을 삭제할까요?',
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
        대화와 첨부 파일이 PC와 이 폰에서 지워지고 되돌릴 수 없어요.{' '}
        {folder === undefined
          ? '이 채팅에서만 쓰던 파일도 함께 지워져요.'
          : `작업 폴더 '${folder}'의 파일은 그대로 남아요.`}
      </p>
      {error !== undefined && (
        <p role="alert" className="text-label text-danger-strong">
          {error}
        </p>
      )}
      <div className="flex gap-2 *:flex-1">
        <Button variant="secondary" onClick={onCancel}>
          취소
        </Button>
        <Button variant="danger" loading={isDeleting} onClick={() => void remove()}>
          삭제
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
        label="채팅방 이름"
        value={text}
        maxLength={MAX_TITLE_LENGTH}
        enterKeyHint="done"
        onChange={(event) => setText(event.target.value)}
        {...(error !== undefined && { error })}
      />
      <Button type="submit" block loading={isSaving} disabled={text.trim() === ''}>
        저장
      </Button>
    </form>
  );
}
