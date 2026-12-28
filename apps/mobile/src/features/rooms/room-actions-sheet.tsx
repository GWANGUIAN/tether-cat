import {
  ArchiveIcon,
  BellIcon,
  BellSlashIcon,
  PencilSimpleIcon,
  PlugsIcon,
  ShieldCheckIcon,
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
import { permissionOptions } from './permission-options.js';

const MAX_TITLE_LENGTH = 60;

export interface RoomActionsSheetProps {
  client: SyncClient;
  /** 있으면 열립니다. */
  room: RoomSummary | undefined;
  onClose: () => void;
  onArchived?: () => void;
}

type View = 'menu' | 'rename' | 'permission' | 'connectors';

/** 채팅방의 이름, 권한, 연동을 바꾸거나 보관합니다. */
export function RoomActionsSheet({ client, room, onClose, onArchived }: RoomActionsSheetProps) {
  const [view, setView] = useState<View>('menu');
  const [{ preferences, permission }, notifications] = useNotifications();
  const canMute = preferences.isEnabled && permission === 'granted';
  const isMuted = room !== undefined && preferences.mutedRoomIds.includes(room.id);
  const connectors =
    useSyncExternalStore(client.subscribe, client.getState).snapshot?.connectors ?? [];
  const toast = useToast();
  const report = (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' });
  const close = () => {
    setView('menu');
    onClose();
  };
  useBack(room !== undefined, close);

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
                close();
                client.updateRoom(room.id, { ...(mode && { permissionMode: mode }) }).catch(report);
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
          {view === 'menu' && (
            <List aria-label="채팅방으로 할 일">
              <ListItem
                title="이름 바꾸기"
                leading={<PencilSimpleIcon aria-hidden className="size-6" />}
                onSelect={() => setView('rename')}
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
                title="보관"
                description="목록에서 숨기고 대화는 PC에 남겨 둬요"
                leading={<ArchiveIcon aria-hidden className="size-6" />}
                onSelect={() => void archive(room)}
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
};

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
