import { DotsThreeIcon, FolderIcon, SidebarSimpleIcon } from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { RoomSummary } from '@tethercat/protocol';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, IconButton } from '@tethercat/ui';
import { type RoomDialogView, RoomMenuItems } from '../rooms/index.js';

export interface RoomHeaderProps {
  client: SyncClient;
  title: string;
  folder: string | undefined;
  statusText: string;
  /** 아직 방이 만들어지지 않았으면 없습니다. */
  room: RoomSummary | undefined;
  /** 볼 작업이 없으면 넣지 않습니다. */
  details: { isOpen: boolean; onToggle: () => void } | undefined;
  onOpenDialog: (roomId: string, view: RoomDialogView) => void;
}

export function RoomHeader({
  client,
  title,
  folder,
  statusText,
  room,
  details,
  onOpenDialog,
}: RoomHeaderProps) {
  return (
    <header className="flex min-h-13 shrink-0 items-center gap-2 py-2 pr-3 pl-5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
        <h1 className="min-w-0 text-body leading-snug font-bold">{title}</h1>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-caption text-text-muted">
          {folder !== undefined && (
            <>
              <span className="flex min-w-0 items-center gap-1">
                <FolderIcon aria-hidden weight="fill" className="size-3.5 shrink-0" />
                {folder}
              </span>
              <span aria-hidden>·</span>
            </>
          )}
          <output>{statusText}</output>
        </span>
      </div>
      {details && (
        <IconButton
          size="sm"
          label={
            details.isOpen
              ? tr('작업 상세 접기', 'Hide task details')
              : tr('작업 상세 열기', 'Show task details')
          }
          aria-expanded={details.isOpen}
          icon={<SidebarSimpleIcon className="-scale-x-100" />}
          onClick={details.onToggle}
        />
      )}
      {room && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              size="sm"
              label={tr('채팅 메뉴', 'Chat menu')}
              icon={<DotsThreeIcon weight="bold" />}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <RoomMenuItems
              client={client}
              room={room}
              onOpenDialog={(view) => onOpenDialog(room.id, view)}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </header>
  );
}
