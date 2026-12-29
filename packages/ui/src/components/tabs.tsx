import { Tabs as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';

export const Tabs = Primitive.Root;

/** 고른 탭의 바탕이 옆 탭으로 미끄러집니다. 위치는 CSS 앵커가 맞추므로 크기를 재지 않습니다. */
export function TabsList({ className, ...props }: ComponentPropsWithRef<typeof Primitive.List>) {
  return (
    <Primitive.List
      className={cn(
        'relative isolate flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-control bg-surface-strong p-1 [scrollbar-width:none] [anchor-scope:--active-tab]',
        'before:absolute before:-z-10 before:rounded-control before:bg-raised before:shadow-thumb before:[position-anchor:--active-tab]',
        'before:[top:anchor(top)] before:[left:anchor(left)] before:[width:anchor-size(width)] before:[height:anchor-size(height)]',
        // 아이폰은 iOS 26부터 앵커를 지원합니다. 그 전에는 미끄러지지 않고 고른 탭만 칠합니다.
        'not-supports-[anchor-name:--a]:before:hidden',
        'before:transition-[left,width] before:duration-240 motion-reduce:before:transition-none',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentPropsWithRef<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      className={cn(
        'focus-ring min-h-11 flex-1 rounded-control px-4.5 py-1.5 text-label font-semibold whitespace-nowrap text-text-muted transition-colors -outline-offset-2',
        'hover:text-text data-[state=active]:text-text data-[state=active]:[anchor-name:--active-tab]',
        'not-supports-[anchor-name:--a]:data-[state=active]:bg-raised not-supports-[anchor-name:--a]:data-[state=active]:shadow-thumb',
        'compact:min-h-8 compact:px-3 compact:py-1',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: ComponentPropsWithRef<typeof Primitive.Content>) {
  return (
    <Primitive.Content
      className={cn('focus-ring motion-rise rounded-md pt-4', className)}
      {...props}
    />
  );
}
