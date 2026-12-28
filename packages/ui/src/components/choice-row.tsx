import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export interface ChoiceText {
  label: ReactNode;
  description?: ReactNode;
}

/** 체크박스, 라디오, 스위치와 글을 한 줄에 놓습니다. 글을 눌러도 선택됩니다. */
export function ChoiceRow({
  id,
  label,
  description,
  controlAt,
  disabled = false,
  className,
  children,
}: ChoiceText & {
  id: string;
  controlAt: 'start' | 'end';
  disabled?: boolean | undefined;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-h-11 items-start gap-3 py-2',
        controlAt === 'end' && 'flex-row-reverse justify-between',
        disabled && 'text-text-muted',
        className,
      )}
    >
      {/* 글이 여러 줄이어도 첫 줄의 가운데에 맞춥니다. */}
      <span
        className={cn('flex h-[1lh] shrink-0 items-center text-body', disabled && 'opacity-45')}
      >
        {children}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <label
          htmlFor={id}
          className={cn('text-body', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}
        >
          {label}
        </label>
        {description !== undefined && (
          <span id={`${id}-description`} className="text-caption text-text-muted">
            {description}
          </span>
        )}
      </span>
    </div>
  );
}

export function describedBy(id: string, description: ReactNode) {
  return description === undefined ? {} : { 'aria-describedby': `${id}-description` };
}
