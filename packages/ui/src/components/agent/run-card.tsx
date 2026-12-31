import { CaretRightIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import { cn } from '../../lib/cn.js';
import type { Tone } from '../../lib/variants.js';
import { Badge } from '../badge.js';
import { cardClass } from '../card-style.js';
import { MascotStatus, type MascotState } from '../chat/mascot-status.js';

export type RunState = 'running' | 'waiting' | 'done' | 'failed' | 'interrupted';

const mascotByState: Record<RunState, MascotState> = {
  running: 'working',
  waiting: 'waiting',
  done: 'done',
  failed: 'error',
  interrupted: 'idle',
};

const toneByState: Record<RunState, Tone> = {
  running: 'primary',
  waiting: 'accent',
  done: 'success',
  failed: 'danger',
  interrupted: 'neutral',
};

export interface RunCardProps {
  state: RunState;
  stateLabel: string;
  /** 지금 하는 일이나 결과 한 줄입니다. */
  title: string;
  /** 예: "1분 12초" */
  elapsed: string;
  /** 예: "12단계" */
  steps: string;
  /** 작업 상세를 엽니다. */
  onOpen?: () => void;
  className?: string;
}

export function RunCard({
  state,
  stateLabel,
  title,
  elapsed,
  steps,
  onOpen,
  className,
}: RunCardProps) {
  const metaId = useId();
  return (
    <section
      className={cn(
        cardClass,
        'relative flex items-center gap-3 py-3',
        onOpen && 'pressable hover:bg-surface-strong',
        className,
      )}
    >
      <MascotStatus state={mascotByState[state]} />
      <div className="min-w-0 flex-1">
        {onOpen ? (
          <button
            type="button"
            aria-describedby={metaId}
            onClick={onOpen}
            className="block w-full text-left text-label font-semibold outline-none after:absolute after:inset-0 after:rounded-card after:outline-2 after:-outline-offset-2 after:outline-transparent focus-visible:after:outline-focus"
          >
            <span data-allow-clamp className="line-clamp-2">
              {title || stateLabel}
            </span>
          </button>
        ) : (
          <p data-allow-clamp className="line-clamp-2 text-label font-semibold">
            {title}
          </p>
        )}
        <p
          id={metaId}
          className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-text-muted tabular-nums"
        >
          <Badge tone={toneByState[state]} dot>
            {stateLabel}
          </Badge>
          <span className="inline-flex gap-x-2 whitespace-nowrap">
            <span>{elapsed}</span>
            <span aria-hidden>·</span>
            <span>{steps}</span>
          </span>
        </p>
      </div>
      {onOpen && (
        <CaretRightIcon weight="bold" aria-hidden className="size-4 shrink-0 text-text-muted" />
      )}
    </section>
  );
}
