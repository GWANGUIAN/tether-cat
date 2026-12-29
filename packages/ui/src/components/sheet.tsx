import { XIcon } from '@phosphor-icons/react';
import { Dialog as Primitive } from 'radix-ui';
import { useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { IconButton } from './icon-button.js';
import { useSheetDrag } from './use-sheet-drag.js';

export const Sheet = Primitive.Root;
export const SheetTrigger = Primitive.Trigger;
export const SheetClose = Primitive.Close;

export interface SheetContentProps extends Omit<
  ComponentPropsWithoutRef<typeof Primitive.Content>,
  'title' | 'asChild'
> {
  title: ReactNode;
  /** 제목 아래의 짧은 상태입니다. 예: "완료 · 1일 전" */
  description?: ReactNode;
  closeLabel: string;
  /** 아래에 고정되는 버튼입니다. */
  footer?: ReactNode;
}

/** 아래에서 올라오는 판입니다. 폰에서는 화면 아래에 붙고, 넓은 화면에서는 떠 있습니다. */
export function SheetContent({
  title,
  description,
  closeLabel,
  footer,
  className,
  children,
  ...props
}: SheetContentProps) {
  const sheet = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const dragHandlers = useSheetDrag(sheet, () => close.current?.click());

  return (
    <Primitive.Portal>
      <Primitive.Overlay className="motion-scrim fixed inset-0 z-40 bg-scrim" />
      <Primitive.Content
        ref={sheet}
        className={cn(
          'motion-sheet fixed inset-x-0 bottom-0 z-40 mx-auto max-w-xl outline-none md:bottom-4',
          // 위로 당겼을 때 아래가 비어 보이지 않게 합니다.
          'after:absolute after:inset-x-0 after:top-full after:h-20 after:bg-elevated md:after:hidden',
          className,
        )}
        {...(description === undefined && { 'aria-describedby': undefined })}
        {...props}
      >
        <div className="squircle flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden rounded-t-sheet bg-elevated text-text shadow-float md:rounded-sheet">
          <header
            className="cursor-grab touch-none px-4 pt-2.5 pb-3 select-none active:cursor-grabbing"
            {...dragHandlers}
          >
            <div aria-hidden className="mx-auto mb-2 h-1.25 w-10 rounded-full bg-line" />
            <div className="grid grid-cols-[44px_1fr_44px] items-center gap-2">
              <Primitive.Close asChild>
                <IconButton
                  ref={close}
                  label={closeLabel}
                  icon={<XIcon weight="bold" />}
                  variant="secondary"
                />
              </Primitive.Close>
              <div className="min-w-0 text-center">
                <Primitive.Title className="text-body leading-snug font-bold">
                  {title}
                </Primitive.Title>
                {description !== undefined && (
                  <Primitive.Description className="text-caption text-text-muted">
                    {description}
                  </Primitive.Description>
                )}
              </div>
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(20px,env(safe-area-inset-bottom))]">
            {children}
          </div>
          {footer !== undefined && (
            <footer className="px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </div>
      </Primitive.Content>
    </Primitive.Portal>
  );
}
