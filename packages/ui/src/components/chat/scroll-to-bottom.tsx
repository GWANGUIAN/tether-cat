import { ArrowDownIcon } from '@phosphor-icons/react';
import { cn } from '../../lib/cn.js';
import { Badge } from '../badge.js';

export interface ScrollToBottomProps {
  /** 새 메시지 수까지 넣은 이름입니다. 예: "맨 아래로, 새 메시지 3개" */
  label: string;
  /** 버튼에 보이는 새 메시지 수입니다. 없거나 0이면 숨깁니다. */
  count?: number | undefined;
  onClick: () => void;
  className?: string;
}

/** 맨 아래에 있지 않을 때만 놓습니다. */
export function ScrollToBottom({ label, count = 0, onClick, className }: ScrollToBottomProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'pressable focus-ring motion-rise relative inline-grid size-11 place-items-center rounded-full bg-elevated text-text shadow-float hover:bg-surface-strong',
        className,
      )}
    >
      <ArrowDownIcon weight="bold" aria-hidden className="size-5" />
      <span className="sr-only">{label}</span>
      {count > 0 && (
        <Badge
          aria-hidden
          tone="primary"
          variant="solid"
          className="absolute -top-2.5 left-1/2 -translate-x-1/2"
        >
          {count > 99 ? '99+' : count}
        </Badge>
      )}
    </button>
  );
}
