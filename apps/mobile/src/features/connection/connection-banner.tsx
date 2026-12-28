import { CloudSlashIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { cn, Spinner } from '@tethercat/ui';
import type { ConnectionSummary } from './connection-summary.js';

/** 연결되지 않았을 때만 보이는 얇은 안내입니다. 저장된 대화는 가리지 않습니다. */
export function ConnectionBanner({
  summary: { status, text, isNoticeable },
}: {
  summary: ConnectionSummary;
}) {
  return (
    <output className="block">
      {isNoticeable && (
        <span
          className={cn(
            'flex items-center justify-center gap-2 px-4 py-2 text-caption font-medium',
            status === 'failed'
              ? 'bg-danger-soft text-danger-strong'
              : 'bg-surface text-text-muted',
          )}
        >
          <StatusIcon status={status} />
          <span>{text}</span>
        </span>
      )}
    </output>
  );
}

function StatusIcon({ status }: Pick<ConnectionSummary, 'status'>) {
  if (status === 'connecting') return <Spinner size="sm" />;
  const Icon = status === 'failed' ? WarningCircleIcon : CloudSlashIcon;
  return <Icon weight="bold" aria-hidden className="size-4 shrink-0" />;
}
