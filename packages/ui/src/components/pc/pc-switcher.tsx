import { CaretDownIcon, CloudSlashIcon, WarningCircleIcon } from '@phosphor-icons/react';
import type { Ref } from 'react';
import { cn } from '../../lib/cn.js';
import { Badge } from '../badge.js';
import { Spinner } from '../spinner.js';

/** `attention`은 업데이트처럼 기다려도 저절로 풀리지 않는 상태입니다. */
export type PcState = 'online' | 'connecting' | 'offline' | 'attention';

export interface PcSwitcherProps {
  name: string;
  /** 누르면 무엇을 하는지 화면 낭독기에 알립니다. 예: "PC 바꾸기" */
  actionLabel: string;
  state: PcState;
  statusText: string;
  /** 연결 문제를 색으로도 알립니다. 잠깐 끊겼다 이어질 때는 넣지 않습니다. */
  noticeable?: boolean;
  /** 다른 PC에서 기다리는 일입니다. `label`은 화면 낭독기가 읽습니다. */
  others?: { count: number; label: string } | undefined;
  onOpen: () => void;
  ref?: Ref<HTMLButtonElement> | undefined;
}

/** 화면 맨 위에서 지금 쓰는 PC와 연결 상태를 보여 주고, 누르면 PC를 고르게 합니다. */
export function PcSwitcher({
  name,
  actionLabel,
  state,
  statusText,
  noticeable = false,
  others,
  onOpen,
  ref,
}: PcSwitcherProps) {
  const hasOthers = others !== undefined && others.count > 0;
  return (
    <div
      className={cn(
        // 상태가 길거나 글자가 크면 이름을 자르기 전에 상태를 아랫줄로 내립니다.
        'flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-4 transition-colors',
        noticeable && (state === 'attention' ? 'bg-danger-soft' : 'bg-surface'),
      )}
    >
      <button
        ref={ref}
        type="button"
        aria-haspopup="dialog"
        onClick={onOpen}
        className="pressable focus-ring -ml-2 flex min-h-11 min-w-34 flex-1 items-center gap-1.5 rounded-md px-2 text-left"
      >
        <span data-allow-clamp className="line-clamp-1 text-label font-bold break-all">
          {name}
        </span>
        <CaretDownIcon weight="bold" aria-hidden className="size-3.5 shrink-0 text-text-muted" />
        {hasOthers && (
          <Badge tone="accent" variant="solid" className="shrink-0">
            <span aria-hidden>{others.count > 99 ? '99+' : others.count}</span>
            <span className="sr-only">{others.label}</span>
          </Badge>
        )}
        <span className="sr-only">{actionLabel}</span>
      </button>
      <output
        className={cn(
          'flex max-w-full items-center gap-1.5 py-1 text-caption font-medium',
          state === 'attention' ? 'text-danger-strong' : 'text-text-muted',
        )}
      >
        <StateIcon state={state} />
        <span>{statusText}</span>
      </output>
    </div>
  );
}

function StateIcon({ state }: { state: PcState }) {
  if (state === 'connecting') return <Spinner size="sm" />;
  if (state === 'online') {
    return <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />;
  }
  const Icon = state === 'attention' ? WarningCircleIcon : CloudSlashIcon;
  return <Icon weight="bold" aria-hidden className="size-4 shrink-0" />;
}
