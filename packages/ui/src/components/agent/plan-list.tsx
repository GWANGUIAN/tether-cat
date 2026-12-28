import { CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import { cn } from '../../lib/cn.js';
import { Spinner } from '../spinner.js';

export type PlanStatus = 'pending' | 'in_progress' | 'completed';

export interface PlanListProps {
  label: string;
  items: readonly { text: string; status: PlanStatus }[];
  statusLabels: Record<PlanStatus, string>;
  className?: string;
}

export function PlanList({ label, items, statusLabels, className }: PlanListProps) {
  return (
    <ol aria-label={label} className={cn('flex min-w-0 flex-col', className)}>
      {items.map(({ text, status }, index) => (
        // 계획은 항상 통째로 바뀌고 같은 문장이 두 번 나올 수 있어 순서를 key로 씁니다.
        // oxlint-disable-next-line react/no-array-index-key
        <li key={index} className="flex min-w-0 gap-2.5 py-1.5 text-label">
          <span className="flex h-[1lh] w-5 shrink-0 items-center justify-center">
            <PlanMark status={status} />
          </span>
          <span
            className={cn(
              'min-w-0',
              status === 'in_progress' && 'font-semibold',
              status === 'completed' && 'text-text-muted',
            )}
          >
            {text} <span className="sr-only">{statusLabels[status]}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function PlanMark({ status }: { status: PlanStatus }) {
  switch (status) {
    case 'pending':
      return <CircleIcon weight="bold" aria-hidden className="size-5 text-control" />;
    case 'in_progress':
      return <Spinner size="sm" className="text-primary-strong" />;
    case 'completed':
      return <CheckCircleIcon weight="fill" aria-hidden className="size-5 text-success" />;
  }
}
