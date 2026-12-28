import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export interface EmptyStateProps extends Omit<ComponentPropsWithRef<'div'>, 'title' | 'children'> {
  /** 보통 `Mascot`을 넣습니다. */
  image?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** 다음에 할 일을 하는 버튼입니다. */
  action?: ReactNode;
}

export function EmptyState({
  image,
  title,
  description,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'mx-auto flex max-w-sm flex-col items-center px-4 py-8 text-center text-balance',
        className,
      )}
      {...props}
    >
      {image !== undefined && <div className="mb-5">{image}</div>}
      <p className="text-title font-bold">{title}</p>
      {description !== undefined && (
        <p className="mt-1.5 text-label text-text-muted">{description}</p>
      )}
      {action !== undefined && <div className="mt-6">{action}</div>}
    </div>
  );
}
