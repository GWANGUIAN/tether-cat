import type { ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';

/** 불러올 내용의 자리입니다. 크기는 `className`으로 실제 내용과 같게 맞춥니다. */
export function Skeleton({ className, ...props }: Omit<ComponentPropsWithRef<'div'>, 'children'>) {
  return (
    <div
      aria-hidden
      className={cn('motion-breathe h-4 rounded-sm bg-surface-strong', className)}
      {...props}
    />
  );
}
