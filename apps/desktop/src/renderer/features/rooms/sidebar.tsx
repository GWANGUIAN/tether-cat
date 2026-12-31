import {
  ArchiveIcon,
  ArrowCircleUpIcon,
  GearSixIcon,
  MagnifyingGlassIcon,
  NotePencilIcon,
} from '@phosphor-icons/react';
import { type RoomEntry, useRoomList } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/protocol';
import { cn, IconButton, Tooltip } from '@tethercat/ui';
import { type ReactNode, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { openSettings } from '../../lib/navigation.js';
import { shortcutText } from '../../lib/shortcut.js';
import { ArchiveDialog } from './archive-dialog.js';
import { phoneStatus } from './phone-status.js';
import type { RoomDialogView } from './room-menu.js';
import { RoomRows } from './room-rows.js';
import { SidebarResizer } from './sidebar-resizer.js';

const dotClass: Record<ReturnType<typeof phoneStatus>['level'], string> = {
  ready: 'bg-success',
  idle: 'bg-control',
  connecting: 'bg-control',
  offline: 'bg-danger',
  attention: 'bg-accent',
};

export interface SidebarProps {
  state: AppState;
  client: SyncClient;
  width: number;
  /** 새 채팅이면 `undefined`입니다. */
  selectedId: string | undefined;
  /** 좁은 창에서 대화 위에 겹쳐 엽니다. */
  isOverlay: boolean;
  onOpenRoom: (roomId: string) => void;
  onOpenDialog: (roomId: string, view: RoomDialogView) => void;
  onNewChat: () => void;
  onSearch: () => void;
}

export function Sidebar({
  state,
  client,
  width,
  selectedId,
  isOverlay,
  onOpenRoom,
  onOpenDialog,
  onNewChat,
  onSearch,
}: SidebarProps) {
  const { active, recent, archived } = useRoomList(client);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const status = phoneStatus(state);
  const { platform } = state.app;
  const { update } = state;
  const pinned = [...active, ...recent]
    .filter((entry) => entry.pinned)
    .toSorted((a, b) => b.updatedAt - a.updatedAt);
  const sections: { name: string; entries: readonly RoomEntry[] }[] = [
    { name: tr('고정', 'Pinned'), entries: pinned },
    { name: tr('진행 중', 'In progress'), entries: active.filter((entry) => !entry.pinned) },
    { name: tr('최근', 'Recent'), entries: recent.filter((entry) => !entry.pinned) },
  ];
  const shown = sections.filter(({ entries }) => entries.length > 0);

  return (
    <nav
      aria-label={tr('채팅', 'Chats')}
      style={{ width }}
      className={cn(
        'flex shrink-0 flex-col bg-surface',
        isOverlay ? 'absolute inset-y-0 left-0 z-20 shadow-float' : 'relative',
      )}
    >
      <div className="flex flex-col gap-0.5 px-2 pt-1 pb-2">
        <SideButton
          icon={<NotePencilIcon />}
          shortcut={shortcutText(platform, 'N')}
          selected={selectedId === undefined}
          onClick={onNewChat}
        >
          {tr('새 채팅', 'New chat')}
        </SideButton>
        <SideButton
          icon={<MagnifyingGlassIcon />}
          shortcut={shortcutText(platform, 'K')}
          onClick={onSearch}
        >
          {tr('검색', 'Search')}
        </SideButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {shown.length === 0 && (
          <p className="px-2.5 pt-3 text-caption text-text-muted">
            {tr(
              '아직 대화가 없어요. 새 채팅에서 할 일을 적어 보세요.',
              'No chats yet. Start a new chat and say what you need.',
            )}
          </p>
        )}
        {shown.map(({ name, entries }) => (
          <section key={name} className="pt-2">
            <h2 className="px-2.5 py-1 text-caption font-medium text-text-muted">{name}</h2>
            <RoomRows
              client={client}
              label={name}
              entries={entries}
              selectedId={selectedId}
              onOpen={onOpenRoom}
              onOpenDialog={onOpenDialog}
            />
          </section>
        ))}
        {archived.length > 0 && (
          <div className="pt-3">
            <SideButton
              icon={<ArchiveIcon />}
              shortcut={String(archived.length)}
              onClick={() => setIsArchiveOpen(true)}
            >
              {tr('보관함', 'Archive')}
            </SideButton>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-0.5 border-t border-line p-2">
        {(update.status === 'available' || update.status === 'ready') && (
          <SideButton
            icon={<ArrowCircleUpIcon />}
            shortcut={update.version}
            onClick={() => openSettings('settings')}
          >
            {tr('새 버전', 'New version')}
          </SideButton>
        )}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => openSettings(status.page)}
            className="focus-ring flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-sm px-2.5 text-left text-caption hover:bg-surface-strong"
          >
            <span
              aria-hidden
              className={cn('mx-1 size-2 shrink-0 rounded-full', dotClass[status.level])}
            />
            <output className="min-w-0">{status.text}</output>
          </button>
          <Tooltip
            content={tr(
              `설정 ${shortcutText(platform, ',')}`,
              `Settings ${shortcutText(platform, ',')}`,
            )}
            side="top"
          >
            <IconButton
              size="sm"
              label={tr('설정', 'Settings')}
              icon={<GearSixIcon />}
              onClick={() => openSettings('status')}
            />
          </Tooltip>
        </div>
      </div>
      <SidebarResizer width={width} />
      <ArchiveDialog
        client={client}
        isOpen={isArchiveOpen}
        selectedId={selectedId}
        onOpen={onOpenRoom}
        onOpenDialog={onOpenDialog}
        onClose={() => setIsArchiveOpen(false)}
      />
    </nav>
  );
}

function SideButton({
  icon,
  shortcut,
  selected = false,
  onClick,
  children,
}: {
  icon: ReactNode;
  /** 오른쪽에 옅게 적는 단축키나 개수입니다. */
  shortcut: string;
  selected?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'focus-ring flex min-h-9 w-full items-center gap-2.5 rounded-sm px-2.5 text-left text-label font-medium [&>svg]:size-4.5',
        selected ? 'bg-primary-soft text-primary-strong' : 'hover:bg-surface-strong',
      )}
      {...(selected && { 'aria-current': true })}
    >
      {icon}
      <span className="flex-1">{children}</span>
      <kbd aria-hidden className="font-sans text-caption font-normal text-text-muted">
        {shortcut}
      </kbd>
    </button>
  );
}
