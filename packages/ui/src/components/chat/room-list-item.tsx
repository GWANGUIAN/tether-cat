import { ChatCircleIcon, FolderIcon, PushPinIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Avatar } from '../avatar.js';
import { Badge } from '../badge.js';
import { ListItem } from '../list.js';
import { MascotStatus } from './mascot-status.js';

export interface RoomListItemProps {
  title: string;
  /** 마지막 글입니다. 두 줄까지 보입니다. */
  preview?: string | undefined;
  time?: string;
  /**
   * 지금 하는 일입니다. `waiting`은 승인이나 답을 기다리는 상태이고, `checking`은 저장된 상태가
   * 지금도 맞는지 확인하는 중입니다.
   */
  activity?: { state: 'working' | 'waiting' | 'checking'; label: string } | undefined;
  /** `label`은 화면 낭독기가 읽습니다. 예: "읽지 않은 메시지 3개" */
  unread?: { count: number; label: string } | undefined;
  /** 고정했으면 넣습니다. */
  pinnedLabel?: string | undefined;
  folder?: string | undefined;
  /** 지금 열려 있는 방입니다. */
  selected?: boolean;
  onSelect: () => void;
  /** 길게 눌렀을 때입니다. */
  onLongPress?: (() => void) | undefined;
  /** 메뉴 버튼처럼 따로 눌리는 요소입니다. */
  action?: ReactNode;
}

export function RoomListItem({
  title,
  preview,
  time,
  activity,
  unread,
  pinnedLabel,
  folder,
  selected = false,
  onSelect,
  onLongPress,
  action,
}: RoomListItemProps) {
  const hasFolder = folder !== undefined && folder !== '';
  const hasUnread = unread !== undefined && unread.count > 0;
  return (
    <ListItem
      title={title}
      selected={selected}
      onSelect={onSelect}
      {...(onLongPress && {
        className: 'select-none',
        onContextMenu: (event) => {
          event.preventDefault();
          onLongPress();
        },
      })}
      leading={
        activity ? (
          <MascotStatus state={activity.state === 'checking' ? 'offline' : activity.state} />
        ) : (
          <Avatar alt="" fallback={firstLetter(title) ?? <ChatCircleIcon weight="fill" />} />
        )
      }
      meta={
        <span className="inline-flex items-center gap-1">
          {pinnedLabel !== undefined && (
            <>
              <PushPinIcon weight="fill" aria-hidden className="size-3.5" />
              <span className="sr-only">{pinnedLabel}</span>
            </>
          )}
          {time}
        </span>
      }
      description={
        <span className="flex flex-col items-start gap-1">
          {preview !== undefined && preview !== '' && (
            <span data-allow-clamp className="line-clamp-2">
              {preview}
            </span>
          )}
          {(activity !== undefined || hasFolder) && (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {activity && (
                <Badge tone={activityTone[activity.state]} dot>
                  {activity.label}
                </Badge>
              )}
              {hasFolder && (
                <span className="inline-flex items-center gap-1">
                  <FolderIcon weight="fill" aria-hidden className="size-3.5 shrink-0" />
                  {folder}
                </span>
              )}
            </span>
          )}
        </span>
      }
      {...((hasUnread || action !== undefined) && {
        trailing: (
          <span className="flex items-center gap-1">
            {hasUnread && (
              <Badge tone="primary" variant="solid">
                <span aria-hidden>{unread.count > 99 ? '99+' : unread.count}</span>
                <span className="sr-only">{unread.label}</span>
              </Badge>
            )}
            {action}
          </span>
        ),
      })}
    />
  );
}

const activityTone = { working: 'primary', waiting: 'accent', checking: 'neutral' } as const;

/** 이모지나 조합된 글자를 반으로 자르지 않습니다. */
function firstLetter(text: string): string | undefined {
  const [first] = new Intl.Segmenter('ko').segment(text.trim());
  return first?.segment;
}
