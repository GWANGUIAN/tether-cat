import { CaretDownIcon } from '@phosphor-icons/react';
import { Accordion as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export const Accordion = Primitive.Root;

export interface AccordionItemProps extends Omit<
  ComponentPropsWithRef<typeof Primitive.Item>,
  'title' | 'asChild'
> {
  title: ReactNode;
  /** 접혀 있어도 보이는 짧은 정보입니다. 예: "215단계 · 17분 51초" */
  meta?: ReactNode;
}

export function AccordionItem({ title, meta, className, children, ...props }: AccordionItemProps) {
  return (
    <Primitive.Item
      className={cn('squircle rounded-card bg-surface not-first:mt-2', className)}
      {...props}
    >
      <Primitive.Header>
        <Primitive.Trigger className="group focus-ring -outline-offset-2 flex min-h-13 w-full items-center gap-3 rounded-card px-4 py-2.5 text-left disabled:cursor-not-allowed disabled:opacity-40">
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
            <span className="text-body font-semibold">{title}</span>{' '}
            {meta !== undefined && (
              <span className="text-caption text-text-muted tabular-nums">{meta}</span>
            )}
          </span>
          <CaretDownIcon
            weight="bold"
            aria-hidden
            className="size-4 shrink-0 text-text-muted transition-[rotate] duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none"
          />
        </Primitive.Trigger>
      </Primitive.Header>
      <Primitive.Content className="motion-accordion">
        <div className="px-4 pb-4 text-label text-text-muted">{children}</div>
      </Primitive.Content>
    </Primitive.Item>
  );
}
