import { CloudSlashIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { cn, Spinner } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import type { ConnectionSummary } from './connection-summary.js';

/** 잠깐 끊겼다 이어질 때마다 깜박이지 않게 기다리는 시간입니다. */
const SHOW_AFTER_MS = 1500;

/** 연결되지 않았을 때만 보이는 얇은 안내입니다. 저장된 대화는 가리지 않습니다. */
export function ConnectionBanner({ summary }: { summary: ConnectionSummary }) {
  const { status, text } = summary;
  const [isLate, setIsLate] = useState(false);
  const isOnline = status === 'online';
  useEffect(() => {
    if (isOnline) return undefined;
    const timer = setTimeout(() => setIsLate(true), SHOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsLate(false);
    };
  }, [isOnline]);
  const isVisible = !isOnline && (isLate || status === 'failed');
  return (
    <output className="block">
      {isVisible && (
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
