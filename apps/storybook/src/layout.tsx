import { cn } from '@tethercat/ui';
import type { ReactNode } from 'react';

/** 컴포넌트 스토리의 바탕입니다. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn('mx-auto flex min-h-dvh max-w-2xl flex-col gap-8 px-4 py-8', className)}>
      {children}
    </main>
  );
}

/** 이름이 붙은 상태 하나 또는 여러 개입니다. */
export function Specimen({
  name,
  children,
  className,
}: {
  name: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="text-caption font-medium text-text-muted">{name}</h2>
      <div className={cn('flex min-w-0 flex-wrap items-center gap-3', className)}>{children}</div>
    </section>
  );
}
