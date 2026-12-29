import { XIcon } from '@phosphor-icons/react';
import { Dialog as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { IconButton } from './icon-button.js';
import { dialogPanelClass, scrimClass } from './overlay-style.js';
import { useReturnFocus } from './use-return-focus.js';

export interface WindowDialogContentProps extends Omit<
  ComponentPropsWithRef<typeof Primitive.Content>,
  'title' | 'asChild'
> {
  /** 화면 낭독기가 읽는 창의 이름입니다. */
  label: string;
  /** 지금 보이는 내용의 제목입니다. */
  title: ReactNode;
  closeLabel: string;
  /** 왼쪽에 놓는 메뉴입니다. 열면 `aria-current`가 있는 항목에 초점을 둡니다. */
  nav: ReactNode;
}

/** PC에서 화면 위에 띄우는 큰 창입니다. `Dialog` 안에 넣습니다. */
export function WindowDialogContent({
  label,
  title,
  closeLabel,
  nav,
  className,
  children,
  ...props
}: WindowDialogContentProps) {
  const returnFocus = useReturnFocus();
  return (
    <Primitive.Portal>
      <Primitive.Overlay className={cn(scrimClass, 'backdrop-blur-sm')}>
        <Primitive.Content
          aria-describedby={undefined}
          className={cn(dialogPanelClass, 'h-full max-h-160 max-w-220 flex-row', className)}
          {...returnFocus}
          onOpenAutoFocus={(event) => {
            returnFocus.onOpenAutoFocus();
            const current =
              event.target instanceof Element && event.target.querySelector('[aria-current]');
            if (!(current instanceof HTMLElement)) return;
            event.preventDefault();
            current.focus();
          }}
          {...props}
        >
          <Primitive.Title className="sr-only">{label}</Primitive.Title>
          {nav}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-15 shrink-0 items-center pr-4 pl-7">
              <h2 className="min-w-0 flex-1 text-title font-bold">{title}</h2>
              <Primitive.Close asChild>
                <IconButton label={closeLabel} icon={<XIcon weight="bold" />} />
              </Primitive.Close>
            </header>
            {children}
          </div>
        </Primitive.Content>
      </Primitive.Overlay>
    </Primitive.Portal>
  );
}
