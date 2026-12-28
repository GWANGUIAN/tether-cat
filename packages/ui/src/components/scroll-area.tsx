import { ScrollArea as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';

export interface ScrollAreaProps extends Omit<
  ComponentPropsWithRef<typeof Primitive.Root>,
  'asChild' | 'aria-label'
> {
  /** 키보드로 이 영역에 들어왔을 때 화면 낭독기가 읽을 이름입니다. */
  label: string;
  orientation?: 'vertical' | 'horizontal';
}

/** 높이나 폭은 `className`으로 정합니다. 스크롤 막대는 내용 위에 떠서 자리를 차지하지 않습니다. */
export function ScrollArea({
  label,
  orientation = 'vertical',
  className,
  children,
  ...props
}: ScrollAreaProps) {
  return (
    <Primitive.Root className={cn('relative flex flex-col overflow-hidden', className)} {...props}>
      <Primitive.Viewport
        // Radix가 스크롤을 다루는 div가 필요해 section으로 바꿀 수 없습니다.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="region"
        aria-label={label}
        tabIndex={0}
        className={cn(
          'focus-ring min-h-0 w-full flex-1 rounded-[inherit] -outline-offset-2',
          // Radix가 넣는 display: table은 긴 글을 줄바꿈하지 않고 밀어냅니다.
          orientation === 'vertical' && '[&>div]:block!',
        )}
      >
        {children}
      </Primitive.Viewport>
      <Primitive.Scrollbar
        orientation={orientation}
        className={cn(
          'motion-fade flex touch-none p-0.5 select-none',
          orientation === 'vertical' ? 'w-2.5' : 'h-2.5 flex-col',
        )}
      >
        <Primitive.Thumb className="relative flex-1 rounded-full bg-control/60 hover:bg-control" />
      </Primitive.Scrollbar>
    </Primitive.Root>
  );
}
