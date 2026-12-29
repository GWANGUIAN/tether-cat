import { XIcon } from '@phosphor-icons/react';
import { Dialog as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { IconButton } from './icon-button.js';
import { dialogPanelClass, scrimClass } from './overlay-style.js';
import { useReturnFocus } from './use-return-focus.js';

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

export interface DialogContentProps extends Omit<
  ComponentPropsWithRef<typeof Primitive.Content>,
  'title' | 'asChild'
> {
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  /** 아래에 고정되는 버튼입니다. 내용이 길어도 항상 보입니다. */
  footer?: ReactNode;
}

export function DialogContent({
  title,
  description,
  closeLabel,
  footer,
  className,
  children,
  ...props
}: DialogContentProps) {
  const returnFocus = useReturnFocus();
  return (
    <Primitive.Portal>
      <Primitive.Overlay className={scrimClass}>
        <Primitive.Content
          className={cn(dialogPanelClass, 'max-w-md', className)}
          {...(description === undefined && { 'aria-describedby': undefined })}
          {...returnFocus}
          {...props}
        >
          <header className="flex items-start gap-3 pt-5 pr-4 pl-6">
            <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1.5">
              <Primitive.Title className="text-title font-bold">{title}</Primitive.Title>
              {description !== undefined && (
                <Primitive.Description className="text-label text-text-muted">
                  {description}
                </Primitive.Description>
              )}
            </div>
            <Primitive.Close asChild>
              <IconButton label={closeLabel} icon={<XIcon weight="bold" />} />
            </Primitive.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-4 pb-6">{children}</div>
          {footer !== undefined && (
            <footer className="flex flex-wrap justify-end gap-2 px-6 pb-6">{footer}</footer>
          )}
        </Primitive.Content>
      </Primitive.Overlay>
    </Primitive.Portal>
  );
}
