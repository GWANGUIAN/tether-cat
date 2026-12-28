import { Progress as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';

export interface ProgressProps extends Omit<
  ComponentPropsWithRef<typeof Primitive.Root>,
  'children' | 'asChild' | 'value' | 'max' | 'aria-label'
> {
  label: string;
  /** 0에서 100 사이입니다. 얼마나 남았는지 모르면 `null`을 넣습니다. */
  value: number | null;
}

/** 케이블이 이어지는 모양입니다. 끝의 점이 현재 위치입니다. */
export function Progress({ label, value, className, ...props }: ProgressProps) {
  const percent = value === null ? null : Math.min(100, Math.max(0, value));
  return (
    <Primitive.Root
      aria-label={label}
      value={percent}
      className={cn(
        'relative h-2 w-full overflow-hidden rounded-full bg-surface-strong',
        className,
      )}
      {...props}
    >
      {percent === null ? (
        <Primitive.Indicator className="motion-glide absolute inset-y-0 w-2/5 rounded-full bg-primary" />
      ) : (
        <Primitive.Indicator
          className="flex h-full min-w-2 items-center justify-end rounded-full bg-primary p-0.5 transition-[width] duration-240 motion-reduce:transition-none"
          style={{ width: `${String(percent)}%` }}
        >
          <span className="size-1 rounded-full bg-on-primary" />
        </Primitive.Indicator>
      )}
    </Primitive.Root>
  );
}
