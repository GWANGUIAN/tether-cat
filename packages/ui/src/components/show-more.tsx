import { CaretDownIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { cn } from '../lib/cn.js';

export interface ShowMoreLabels {
  /** 접힌 항목 수를 넣어 만듭니다. 예: "12개 더 보기" */
  getMore: (hiddenCount: number) => string;
  less: string;
}

/** 항목이 많으면 앞부분만 보여 줍니다. 하나만 남으면 버튼과 자리가 같으므로 접지 않습니다. */
export function useShowMore<Item>(items: readonly Item[], limit: number) {
  const [isExpanded, setIsExpanded] = useState(false);
  const canFold = items.length > limit + 1;
  return {
    visible: canFold && !isExpanded ? items.slice(0, limit) : items,
    toggle: canFold
      ? {
          isExpanded,
          hiddenCount: items.length - limit,
          onToggle: () => {
            setIsExpanded(!isExpanded);
          },
        }
      : null,
  };
}

export function ShowMoreButton({
  isExpanded,
  hiddenCount,
  onToggle,
  labels,
  className,
}: {
  isExpanded: boolean;
  hiddenCount: number;
  onToggle: () => void;
  labels: ShowMoreLabels;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={isExpanded}
      onClick={onToggle}
      className={cn(
        'pressable focus-ring flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md px-3 py-2 text-label font-semibold text-text-muted hover:bg-surface-strong hover:text-text',
        className,
      )}
    >
      {isExpanded ? labels.less : labels.getMore(hiddenCount)}
      <CaretDownIcon
        weight="bold"
        aria-hidden
        className={cn('size-4 shrink-0', isExpanded && 'rotate-180')}
      />
    </button>
  );
}
