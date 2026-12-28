import { AlertDialog as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { Button } from './button.js';
import { dialogPanelClass, scrimClass } from './overlay-style.js';

export const AlertDialog = Primitive.Root;
export const AlertDialogTrigger = Primitive.Trigger;

export interface AlertDialogContentProps extends Omit<
  ComponentPropsWithRef<typeof Primitive.Content>,
  'title' | 'asChild' | 'children'
> {
  title: ReactNode;
  /** 누르면 무슨 일이 일어나는지, 되돌릴 수 있는지를 적습니다. */
  description: ReactNode;
  image?: ReactNode;
  cancelLabel: string;
  actionLabel: string;
  onAction: () => void;
  tone?: 'primary' | 'danger';
}

/** 답하기 전에는 닫히지 않습니다. 처음 포커스는 취소 버튼에 있습니다. */
export function AlertDialogContent({
  title,
  description,
  image,
  cancelLabel,
  actionLabel,
  onAction,
  tone = 'primary',
  className,
  ...props
}: AlertDialogContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className={scrimClass}>
        <Primitive.Content className={cn(dialogPanelClass, 'max-w-sm', className)} {...props}>
          <div className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto px-6 pt-8 text-center text-balance">
            {image !== undefined && <div className="mb-2">{image}</div>}
            <Primitive.Title className="text-title font-bold">{title}</Primitive.Title>
            <Primitive.Description className="text-label text-text-muted">
              {description}
            </Primitive.Description>
          </div>
          <div className="flex flex-wrap gap-2 p-6 *:min-w-[min(100%,8rem)] *:flex-1">
            <Primitive.Cancel asChild>
              <Button variant="secondary" size="lg">
                {cancelLabel}
              </Button>
            </Primitive.Cancel>
            <Primitive.Action asChild onClick={onAction}>
              <Button variant={tone} size="lg">
                {actionLabel}
              </Button>
            </Primitive.Action>
          </div>
        </Primitive.Content>
      </Primitive.Overlay>
    </Primitive.Portal>
  );
}
