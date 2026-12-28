import { Tooltip as Primitive } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';

/** 앱의 가장 바깥에 한 번 둡니다. */
export const TooltipProvider = Primitive.Provider;

export interface TooltipProps extends Omit<Primitive.TooltipProps, 'children'> {
  content: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  /** 포커스를 받을 수 있는 요소 하나입니다. */
  children: ReactElement;
}

/** 마우스와 키보드에서만 보입니다. 폰에서는 뜨지 않으므로 꼭 알아야 할 내용은 화면에 적습니다. */
export function Tooltip({ content, side = 'top', children, ...props }: TooltipProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          side={side}
          sideOffset={8}
          collisionPadding={12}
          className="motion-pop z-50 max-w-64 origin-(--radix-tooltip-content-transform-origin) rounded-sm bg-text px-3 py-1.5 text-caption font-medium text-bg"
        >
          {content}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
