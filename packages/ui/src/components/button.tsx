import type { ComponentPropsWithRef, MouseEvent, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { buttonVariantClass, type ButtonVariant, type ControlSize } from '../lib/variants.js';
import { Spinner } from './spinner.js';

const sizeClass: Record<ControlSize, string> = {
  sm: 'hit-area min-h-9 px-3.5 py-1.5 text-label gap-1.5 [--icon:18px] compact:min-h-8 compact:px-3 compact:py-1 compact:[--icon:16px] compact:after:hidden',
  md: 'min-h-11 px-5 py-2 text-label gap-2 [--icon:20px] compact:min-h-9 compact:px-4 compact:py-1.5 compact:[--icon:18px]',
  lg: 'min-h-13 px-6 py-2.5 text-body gap-2 [--icon:22px] compact:min-h-11 compact:px-5 compact:py-2 compact:text-label',
};

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: ButtonVariant;
  size?: ControlSize;
  icon?: ReactNode;
  /** 처리하는 동안 누를 수 없게 합니다. 폭과 포커스는 그대로 유지합니다. */
  loading?: boolean;
  /** 부모의 폭을 채웁니다. */
  block?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  block = false,
  className,
  children,
  onClick,
  type = 'button',
  ...props
}: ButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (loading) {
      // 폼 제출과 Radix Trigger의 동작까지 막습니다.
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  return (
    <button
      type={type}
      className={cn(
        'pressable focus-ring relative inline-flex items-center justify-center rounded-control text-center font-semibold',
        'disabled:cursor-not-allowed disabled:opacity-40 aria-busy:cursor-progress',
        buttonVariantClass[variant],
        sizeClass[size],
        block && 'w-full',
        className,
      )}
      onClick={handleClick}
      {...(loading && { 'aria-busy': true, 'aria-disabled': true })}
      {...props}
    >
      {loading && (
        <span className="absolute inset-0 grid place-items-center">
          <Spinner size={size === 'lg' ? 'md' : 'sm'} />
        </span>
      )}
      {icon !== undefined && (
        <span aria-hidden className={cn('shrink-0 [&>svg]:size-(--icon)', loading && 'opacity-0')}>
          {icon}
        </span>
      )}
      <span className={cn('min-w-0', loading && 'opacity-0')}>{children}</span>
    </button>
  );
}
