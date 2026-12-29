import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { buttonVariantClass, type ButtonVariant, type ControlSize } from '../lib/variants.js';

const sizeClass: Record<ControlSize, string> = {
  sm: 'hit-area size-9 [&>svg]:size-5 compact:size-8 compact:[&>svg]:size-4.5 compact:after:hidden',
  md: 'size-11 [&>svg]:size-5.5 compact:size-9 compact:[&>svg]:size-5',
  lg: 'size-13 [&>svg]:size-6',
};

export interface IconButtonProps extends Omit<
  ComponentPropsWithRef<'button'>,
  'children' | 'aria-label'
> {
  /** 아이콘만으로는 뜻을 알 수 없으므로 반드시 적습니다. */
  label: string;
  icon: ReactNode;
  variant?: ButtonVariant;
  size?: ControlSize;
}

export function IconButton({
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        'pressable focus-ring inline-grid shrink-0 place-items-center rounded-full',
        'disabled:cursor-not-allowed disabled:opacity-40',
        buttonVariantClass[variant],
        sizeClass[size],
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  );
}
