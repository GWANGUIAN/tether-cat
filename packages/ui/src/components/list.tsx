import { CaretRightIcon } from '@phosphor-icons/react';
import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export interface ListProps extends ComponentPropsWithRef<'ul'> {
  /** `card`는 옅은 바탕의 카드로 묶습니다. 설정처럼 관련 있는 항목을 모을 때 씁니다. */
  variant?: 'plain' | 'card';
  /** 처음 보일 때 항목이 차례로 나타납니다. */
  reveal?: boolean;
}

export function List({ variant = 'plain', reveal = false, className, ...props }: ListProps) {
  return (
    <ul
      className={cn(
        'flex flex-col',
        variant === 'card' && 'squircle rounded-card bg-surface p-1.5',
        reveal && 'motion-reveal',
        className,
      )}
      {...props}
    />
  );
}

export interface ListItemProps extends Omit<ComponentPropsWithRef<'li'>, 'title' | 'onSelect'> {
  title: ReactNode;
  /** 제목을 한 줄로 줄입니다. `meta`는 오른쪽에 남고, 글자가 커서 제목 자리가 모자랄 때만 다음 줄로 갑니다. */
  truncateTitle?: boolean;
  description?: ReactNode;
  /** 앞에 놓는 `Avatar`나 아이콘입니다. */
  leading?: ReactNode;
  /** 제목 오른쪽의 짧은 정보입니다. 예: 시각, 현재 값 */
  meta?: ReactNode;
  /** 끝에 놓는 요소입니다. 버튼을 넣으면 항목과 따로 눌립니다. */
  trailing?: ReactNode;
  /** 있으면 항목 전체를 누를 수 있습니다. */
  onSelect?: () => void;
  /** 지금 열려 있는 항목입니다. */
  selected?: boolean;
  disabled?: boolean;
  /** 누르면 다음 화면으로 넘어간다는 화살표를 붙입니다. */
  chevron?: boolean;
}

export function ListItem({
  title,
  truncateTitle = false,
  description,
  leading,
  meta,
  trailing,
  onSelect,
  selected = false,
  disabled = false,
  chevron = false,
  className,
  ...props
}: ListItemProps) {
  const descriptionId = useId();
  const hasDescription = description !== undefined;
  const titleClass = cn('min-w-0 text-body font-medium', truncateTitle && 'flex-1 basis-[8em]');
  const shownTitle = truncateTitle ? (
    <span data-allow-clamp className="line-clamp-1 break-all">
      {title}
    </span>
  ) : (
    title
  );
  return (
    <li
      className={cn(
        'relative flex min-h-14 items-center gap-3 rounded-md px-3 py-2.5',
        onSelect &&
          !disabled &&
          'pressable hover:bg-surface-strong has-[>div>button:active]:bg-surface-strong',
        selected && 'bg-primary-soft hover:bg-primary-soft',
        // 왜 쓸 수 없는지 적힌 설명은 읽을 수 있어야 하므로 글자는 흐리게 하지 않습니다.
        disabled && 'text-text-muted',
        className,
      )}
      {...props}
    >
      {leading !== undefined && (
        <span className={cn('flex shrink-0', disabled && 'opacity-45')}>{leading}</span>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          {onSelect ? (
            <button
              type="button"
              disabled={disabled}
              onClick={onSelect}
              className={cn(
                titleClass,
                'text-left outline-none after:absolute after:inset-0 after:rounded-md after:outline-2 after:-outline-offset-2 after:outline-transparent focus-visible:after:outline-focus disabled:cursor-not-allowed',
              )}
              {...(hasDescription && { 'aria-describedby': descriptionId })}
              {...(selected && { 'aria-current': true })}
            >
              {shownTitle}
            </button>
          ) : (
            <span className={titleClass}>{shownTitle}</span>
          )}
          {meta !== undefined && (
            <span className="text-caption text-text-muted tabular-nums">{meta}</span>
          )}
        </span>
        {hasDescription && (
          <span id={descriptionId} className="text-caption text-text-muted">
            {description}
          </span>
        )}
      </div>
      {trailing !== undefined && (
        // 버튼이 없는 표시를 눌러도 항목이 눌리게 합니다.
        <span className="pointer-events-none relative z-1 flex shrink-0 has-[button,a,input]:pointer-events-auto">
          {trailing}
        </span>
      )}
      {chevron && (
        <CaretRightIcon weight="bold" aria-hidden className="size-4 shrink-0 text-text-muted" />
      )}
    </li>
  );
}
