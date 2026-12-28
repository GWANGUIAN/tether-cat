import type { RunState } from '@tethercat/protocol';
import { Banner, Button, RunCard } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { nextStep } from '../../lib/errors.js';
import { useChatActions } from './chat-actions.js';
import { formatDuration } from './format-duration.js';

export interface RunSummaryProps {
  run: RunState;
  /** 마지막 작업이라 이어서 다시 시도할 수 있습니다. */
  canRetry: boolean;
  isOnline: boolean;
}

export function RunSummary({ run, canRetry, isOnline }: RunSummaryProps) {
  if (run.status === 'failed') return <FailedRun run={run} canRetry={canRetry} />;
  if (run.status === 'interrupted') {
    return (
      <p className="py-1 text-center text-caption text-text-muted">
        {run.error?.message ?? '작업을 중단했어요'}
      </p>
    );
  }
  return <ProgressCard run={run} isOnline={isOnline} />;
}

function ProgressCard({ run, isOnline }: Pick<RunSummaryProps, 'run' | 'isOnline'>) {
  const isRunning = run.status === 'running';
  const now = useNow(isRunning && isOnline);
  // 연결되지 않았으면 이미 끝났을 수 있어 "작업 중"이라고 하지 않습니다.
  const isUnknown = isRunning && !isOnline;
  const current = run.steps.findLast(({ status }) => status === 'running') ?? run.steps.at(-1);
  const elapsed = run.durationMs ?? Math.max(0, now - run.startedAt);
  return (
    <RunCard
      state={isUnknown ? 'interrupted' : isRunning ? 'running' : 'done'}
      stateLabel={isUnknown ? '확인하는 중' : isRunning ? '작업 중' : '완료'}
      title={(isRunning ? current?.label : undefined) ?? '작업했어요'}
      elapsed={isUnknown ? '연결되면 알 수 있어요' : formatDuration(elapsed)}
      steps={`${run.steps.length}단계`}
    />
  );
}

function FailedRun({ run, canRetry }: Pick<RunSummaryProps, 'run' | 'canRetry'>) {
  const { retryRun } = useChatActions();
  const { error } = run;
  return (
    <Banner
      tone="danger"
      title={error?.message ?? '작업하지 못했습니다.'}
      action={
        canRetry &&
        error?.retryable === true && (
          <Button size="sm" variant="secondary" onClick={retryRun}>
            다시 시도
          </Button>
        )
      }
    >
      {error && nextStep(error)}
      {error?.code === 'INTERNAL' && ` (진단 번호 ${run.id.slice(0, 8)})`}
    </Banner>
  );
}

/** `active`인 동안 1초마다 바뀌는 지금 시각입니다. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}
