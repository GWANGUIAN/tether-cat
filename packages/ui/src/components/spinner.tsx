import type { ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';
import type { ControlSize } from '../lib/variants.js';

const sizeClass: Record<ControlSize, string> = { sm: 'size-4.5', md: 'size-6', lg: 'size-10' };

export interface SpinnerProps extends Omit<ComponentPropsWithRef<'span'>, 'children'> {
  size?: ControlSize;
  /** 화면 낭독기가 읽을 말입니다. 옆에 같은 뜻의 글이 있으면 생략합니다. */
  label?: string;
}

/** 고양이 목걸이와 방울 모양입니다. 방울이 목걸이를 따라 돕니다. */
export function Spinner({ size = 'md', label, className, ...props }: SpinnerProps) {
  return (
    <span
      {...(label === undefined ? { 'aria-hidden': true } : { role: 'status', 'aria-label': label })}
      className={cn('inline-flex shrink-0', sizeClass[size], className)}
      {...props}
    >
      <svg viewBox="0 0 24 24" fill="none" className="motion-orbit size-full" aria-hidden>
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.18" />
        <path
          d="M3 12a9 9 0 0 1 9-9"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="13.5" cy="3.4" r="3" className="fill-accent" />
      </svg>
    </span>
  );
}
