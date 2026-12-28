import { DropdownMenu as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { menuItemClass, menuSurfaceClass } from './menu-style.js';

export const DropdownMenu = Primitive.Root;
export const DropdownMenuTrigger = Primitive.Trigger;

export function DropdownMenuContent({
  className,
  ...props
}: ComponentPropsWithRef<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        sideOffset={8}
        collisionPadding={12}
        className={cn(
          menuSurfaceClass,
          'max-h-(--radix-dropdown-menu-content-available-height) max-w-[min(320px,calc(100vw-24px))] min-w-52',
          'origin-(--radix-dropdown-menu-content-transform-origin)',
          className,
        )}
        {...props}
      />
    </Primitive.Portal>
  );
}

export interface DropdownMenuItemProps extends Omit<
  ComponentPropsWithRef<typeof Primitive.Item>,
  'asChild'
> {
  icon?: ReactNode;
  /** 오른쪽에 옅게 보이는 짧은 글입니다. 단축키나 현재 값을 적습니다. */
  meta?: ReactNode;
  tone?: 'neutral' | 'danger';
}

export function DropdownMenuItem({
  icon,
  meta,
  tone = 'neutral',
  className,
  children,
  ...props
}: DropdownMenuItemProps) {
  return (
    <Primitive.Item
      className={cn(
        menuItemClass,
        tone === 'danger' && 'text-danger-strong data-highlighted:bg-danger-soft',
        className,
      )}
      {...props}
    >
      {icon !== undefined && (
        <span
          aria-hidden
          className={cn('shrink-0 [&>svg]:size-5', tone === 'neutral' && 'text-text-muted')}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">{children}</span>
      {meta !== undefined && <span className="text-caption text-text-muted">{meta}</span>}
    </Primitive.Item>
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: ComponentPropsWithRef<typeof Primitive.Label>) {
  return (
    <Primitive.Label
      className={cn('px-3 pt-2 pb-1 text-caption font-medium text-text-muted', className)}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentPropsWithRef<typeof Primitive.Separator>) {
  return <Primitive.Separator className={cn('mx-3 my-1.5 h-px bg-line', className)} {...props} />;
}
