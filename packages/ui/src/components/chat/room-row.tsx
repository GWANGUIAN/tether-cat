import { ChatCircleIcon, FolderIcon } from '@phosphor-icons/react';
import type { MouseEventHandler, ReactNode } from 'react';
import { cn } from '../../lib/cn.js';

export interface RoomRowProps {
  title: string;
  time: string;
  /** 진행 중인 방에만 넣습니다. 지금 하는 일을 둘째 줄에 적습니다. */
  activity?: { state: 'working' | 'waiting' | 'checking'; label: string } | undefined;
  /** `label`은 화면 낭독기가 읽습니다. 예: "읽지 않은 메시지 3개" */
  unread?: { count: number; label: string } | undefined;
  folder?: string | undefined;
  /** 지금 열려 있는 방입니다. */
  selected?: boolean;
  onSelect: () => void;
  onContextMenu?: MouseEventHandler;
  /** 마우스를 올리거나 키보드로 들어왔을 때 시각 자리에 보이는 버튼입니다. */
  action?: ReactNode;
}

const dotClass = {
  working: 'motion-breathe bg-primary',
  waiting: 'bg-accent',
  checking: 'bg-control',
} as const;

/** PC의 왼쪽 목록에 놓는 촘촘한 방 한 줄입니다. 폰에서는 `RoomListItem`을 씁니다. */
export function RoomRow({
  title,
  time,
  activity,
  unread,
  folder,
  selected = false,
  onSelect,
  onContextMenu,
  action,
}: RoomRowProps) {
  const hasFolder = folder !== undefined && folder !== '';
  const hasUnread = unread !== undefined && unread.count > 0;
  const Icon = hasFolder ? FolderIcon : ChatCircleIcon;
  return (
    // 같은 메뉴를 여는 버튼이 줄 안에 따로 있습니다.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      onContextMenu={onContextMenu}
      className={cn(
        'group/row relative flex min-h-9 items-start gap-2.5 rounded-sm px-2.5 py-2 text-label transition-colors',
        selected ? 'bg-primary-soft' : 'hover:bg-surface-strong',
      )}
    >
      <span aria-hidden className="grid h-[1lh] w-4 shrink-0 place-items-center">
        {activity ? (
          <span className={cn('size-2 rounded-full', dotClass[activity.state])} />
        ) : (
          <Icon
            weight={selected ? 'fill' : 'regular'}
            className={cn('size-4', selected ? 'text-primary-strong' : 'text-text-muted')}
          />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onSelect}
          title={title}
          className={cn(
            'block w-full truncate text-left outline-none',
            'after:absolute after:inset-0 after:rounded-sm after:outline-2 after:-outline-offset-2 after:outline-transparent focus-visible:after:outline-focus',
            (hasUnread || selected || activity) && 'font-semibold',
          )}
          {...(selected && { 'aria-current': true })}
        >
          <span data-allow-clamp>{title}</span>
          {hasFolder && <span className="sr-only">, {folder}</span>}
        </button>
        {activity && (
          <p
            className={cn(
              'text-caption',
              activity.state === 'waiting' ? 'text-accent-strong' : 'text-text-muted',
            )}
          >
            {activity.label}
          </p>
        )}
      </div>
      <span
        className={cn(
          'flex h-[1lh] shrink-0 items-center text-caption text-text-muted tabular-nums',
          action !== undefined && 'group-focus-within/row:opacity-0 group-hover/row:opacity-0',
        )}
      >
        {hasUnread ? (
          <>
            <span aria-hidden className="size-2 rounded-full bg-primary" />
            <span className="sr-only">{unread.label}</span>
          </>
        ) : (
          time
        )}
      </span>
      {action !== undefined && (
        <span className="absolute top-0.5 right-1 z-1 opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 has-[[data-state=open]]:opacity-100">
          {action}
        </span>
      )}
    </li>
  );
}
