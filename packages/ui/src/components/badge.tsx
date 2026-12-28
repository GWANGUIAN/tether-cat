import type { ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';
import { softToneClass, solidToneClass, type Tone } from '../lib/variants.js';

const dotClass: Record<Tone, string> = {
  neutral: 'bg-control',
  primary: 'bg-primary',
  accent: 'bg-accent',
  success: 'bg-success',
  danger: 'bg-danger',
};

export interface BadgeProps extends ComponentPropsWithRef<'span'> {
  tone?: Tone;
  /** `solid`는 읽지 않은 수처럼 눈에 띄어야 할 때만 씁니다. */
  variant?: 'soft' | 'solid';
  /** 앞에 상태를 나타내는 점을 붙입니다. */
  dot?: boolean;
}

export function Badge({
  tone = 'neutral',
  variant = 'soft',
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex min-h-6 min-w-[calc(1lh+4px)] items-center justify-center gap-1.5 rounded-control px-2.5 py-0.5 text-caption font-semibold tabular-nums',
        variant === 'soft' ? softToneClass[tone] : cn(solidToneClass[tone], 'px-1.5'),
        className,
      )}
      {...props}
    >
      {dot && <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', dotClass[tone])} />}
      {children}
    </span>
  );
}
