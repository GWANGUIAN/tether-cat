import { DotsThreeIcon } from '@phosphor-icons/react';
import { formatRoomTime, type RoomEntry } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { plural, tr } from '@tethercat/i18n';
import type { RoomSummary } from '@tethercat/protocol';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  IconButton,
  RoomRow,
} from '@tethercat/ui';
import { useState } from 'react';
import { PointMenu } from '../../lib/point-menu.js';
import { type RoomDialogView, RoomMenuItems } from './room-menu.js';

export interface RoomRowsProps {
  client: SyncClient;
  label: string;
  entries: readonly RoomEntry[];
  selectedId: string | undefined;
  onOpen: (roomId: string) => void;
  onOpenDialog: (roomId: string, view: RoomDialogView) => void;
}

/** 방 목록의 한 구역입니다. 줄마다 버튼과 오른쪽 버튼으로 같은 메뉴를 엽니다. */
export function RoomRows({
  client,
  label,
  entries,
  selectedId,
  onOpen,
  onOpenDialog,
}: RoomRowsProps) {
  const [menu, setMenu] = useState<{ room: RoomSummary; position: { x: number; y: number } }>();
  return (
    <>
      <ul aria-label={label} className="flex flex-col gap-px">
        {entries.map(({ id, title, updatedAt, folder, activity, unread, summary }) => (
          <RoomRow
            key={id}
            title={title}
            time={formatRoomTime(updatedAt)}
            folder={folder}
            activity={activity}
            unread={{
              count: unread,
              label: tr(`읽지 않은 메시지 ${String(unread)}개`, plural(unread, 'unread message')),
            }}
            selected={id === selectedId}
            onSelect={() => onOpen(id)}
            {...(summary && {
              onContextMenu: (event) => {
                event.preventDefault();
                setMenu({ room: summary, position: { x: event.clientX, y: event.clientY } });
              },
              action: (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <IconButton
                      size="sm"
                      label={tr(`${title} 메뉴`, `${title} menu`)}
                      icon={<DotsThreeIcon />}
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <RoomMenuItems
                      client={client}
                      room={summary}
                      onOpenDialog={(view) => onOpenDialog(id, view)}
                    />
                  </DropdownMenuContent>
                </DropdownMenu>
              ),
            })}
          />
        ))}
      </ul>
      {menu && (
        <PointMenu
          label={tr(`${menu.room.title} 메뉴`, `${menu.room.title} menu`)}
          position={menu.position}
          onClose={() => setMenu(undefined)}
        >
          <RoomMenuItems
            client={client}
            room={menu.room}
            onOpenDialog={(view) => onOpenDialog(menu.room.id, view)}
          />
        </PointMenu>
      )}
    </>
  );
}
