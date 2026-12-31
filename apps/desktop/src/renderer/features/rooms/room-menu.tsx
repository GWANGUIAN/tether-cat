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
import { tr } from '@tethercat/i18n';
import type { RoomSummary } from '@tethercat/protocol';
import { DropdownMenuItem, DropdownMenuSeparator, useToast } from '@tethercat/ui';
import { useSyncExternalStore } from 'react';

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
      title: tr('보관했어요', 'Archived'),
      description: room.title,
      action: {
        label: tr('되돌리기', 'Undo'),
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
        {tr('이름 바꾸기', 'Rename')}
      </DropdownMenuItem>
      <DropdownMenuItem
        icon={room.pinned ? <PushPinSlashIcon /> : <PushPinIcon />}
        onSelect={() => void change({ pinned: !room.pinned }).catch(report)}
      >
        {room.pinned ? tr('고정 풀기', 'Unpin') : tr('맨 위에 고정', 'Pin to top')}
      </DropdownMenuItem>
      <DropdownMenuItem
        icon={<ShieldCheckIcon />}
        meta={permissionOptions.find(({ value }) => value === room.permissionMode)?.label}
        onSelect={() => onOpenDialog('permission')}
      >
        {tr('권한', 'Permission')}
      </DropdownMenuItem>
      {(snapshot?.connectors.length ?? 0) > 0 && (
        <DropdownMenuItem
          icon={<PlugsIcon />}
          meta={
            room.connectorIds.length > 0
              ? tr(
                  `${String(room.connectorIds.length)}개`,
                  `${String(room.connectorIds.length)} on`,
                )
              : tr('없음', 'None')
          }
          onSelect={() => onOpenDialog('connectors')}
        >
          {tr('연동', 'Connectors')}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem icon={<ExportIcon />} onSelect={() => onOpenDialog('export')}>
        {tr('대화 내보내기', 'Export chat')}
      </DropdownMenuItem>
      {room.archived ? (
        <DropdownMenuItem
          icon={<TrayArrowUpIcon />}
          onSelect={() => void change({ archived: false }).catch(report)}
        >
          {tr('보관함에서 꺼내기', 'Unarchive')}
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem icon={<ArchiveIcon />} onSelect={() => void archive().catch(report)}>
          {tr('보관', 'Archive')}
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem tone="danger" icon={<TrashIcon />} onSelect={() => onOpenDialog('delete')}>
        {tr('삭제', 'Delete')}
      </DropdownMenuItem>
    </>
  );
}
