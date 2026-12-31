import {
  ArchiveIcon,
  ExportIcon,
  PencilSimpleIcon,
  PlugsIcon,
  PushPinIcon,
  PushPinSlashIcon,
  ShieldCheckIcon,
  TrashIcon,
  TrayArrowUpIcon,
} from '@phosphor-icons/react';
import { ContextUsage, errorMessage, permissionOptions } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import type { RoomSummary } from '@tethercat/protocol';
import { DropdownMenuItem, DropdownMenuSeparator, useToast } from '@tethercat/ui';
import { useSyncExternalStore } from 'react';
import { t } from '../../../messages/index.js';

/** 메뉴에서 고르면 여는 대화상자입니다. */
export type RoomDialogView = 'rename' | 'permission' | 'connectors' | 'export' | 'delete';

export interface RoomMenuItemsProps {
  client: SyncClient;
  room: RoomSummary;
  onOpenDialog: (view: RoomDialogView) => void;
}

/** 방 머리글, 목록의 버튼, 오른쪽 버튼 메뉴에 같은 항목을 보여 줍니다. */
export function RoomMenuItems({ client, room, onOpenDialog }: RoomMenuItemsProps) {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const toast = useToast();
  const report = (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' });
  const change = (changes: Parameters<SyncClient['updateRoom']>[1]) =>
    client.updateRoom(room.id, changes);
  const archive = async () => {
    await change({ archived: true });
    toast({
      title: t('rooms.archived'),
      description: room.title,
      action: {
        label: t('rooms.undo'),
        onSelect: () => void change({ archived: false }).catch(report),
      },
    });
  };
  return (
    <>
      {room.contextPercent !== undefined && (
        <div className="pb-2">
          <ContextUsage percent={room.contextPercent} />
        </div>
      )}
      <DropdownMenuItem icon={<PencilSimpleIcon />} onSelect={() => onOpenDialog('rename')}>
        {t('rooms.rename')}
      </DropdownMenuItem>
      <DropdownMenuItem
        icon={room.pinned ? <PushPinSlashIcon /> : <PushPinIcon />}
        onSelect={() => void change({ pinned: !room.pinned }).catch(report)}
      >
        {room.pinned ? t('rooms.unpin') : t('rooms.pin-to-top')}
      </DropdownMenuItem>
      <DropdownMenuItem
        icon={<ShieldCheckIcon />}
        meta={permissionOptions.find(({ value }) => value === room.permissionMode)?.label}
        onSelect={() => onOpenDialog('permission')}
      >
        {t('rooms.permission')}
      </DropdownMenuItem>
      {(snapshot?.connectors.length ?? 0) > 0 && (
        <DropdownMenuItem
          icon={<PlugsIcon />}
          meta={
            room.connectorIds.length > 0
              ? t('rooms.count-on', { count: room.connectorIds.length })
              : t('rooms.none')
          }
          onSelect={() => onOpenDialog('connectors')}
        >
          {t('rooms.connectors')}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem icon={<ExportIcon />} onSelect={() => onOpenDialog('export')}>
        {t('rooms.export-chat')}
      </DropdownMenuItem>
      {room.archived ? (
        <DropdownMenuItem
          icon={<TrayArrowUpIcon />}
          onSelect={() => void change({ archived: false }).catch(report)}
        >
          {t('rooms.unarchive')}
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem icon={<ArchiveIcon />} onSelect={() => void archive().catch(report)}>
          {t('rooms.archive')}
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem tone="danger" icon={<TrashIcon />} onSelect={() => onOpenDialog('delete')}>
        {t('rooms.delete')}
      </DropdownMenuItem>
    </>
  );
}
