import { CaretRightIcon } from '@phosphor-icons/react';
import { plural, tr } from '@tethercat/i18n';
import type { PlanItem, RunState } from '@tethercat/protocol';
import { Banner, Button, PlanList, RunCard } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { countSteps } from '../conversation/rows.js';
import { nextStep } from '../errors.js';
import { planStatusLabels } from '../labels.js';
import { formatDuration } from './format-duration.js';

/** 하던 대화에 이어서 다시 하게 하는 말입니다. 전달되지 않은 지시도 함께 전해집니다. */
const RETRY_TEXT = tr('다시 시도해 주세요.', 'Please try again.');
/** 할 일이 많으면 지금 하는 일 근처만 보여 줍니다. 전체는 작업 상세에 있습니다. */
const VISIBLE_PLAN = 5;

export interface RunSummaryProps {
  run: RunState;
  /** 마지막 작업이라 이어서 다시 시도할 수 있습니다. */
  canRetry: boolean;
  /** 사용자의 답을 기다리고 있습니다. */
  isWaiting: boolean;
  isOnline: boolean;
}

/** 작업 중에는 지금 하는 일을 보여 주고, 끝나면 결과를 가리지 않게 한 줄로 접습니다. */
export function RunSummary({ run, canRetry, isWaiting, isOnline }: RunSummaryProps) {
  if (run.status === 'running') {
    return <ProgressCard run={run} isWaiting={isWaiting} isOnline={isOnline} />;
  }
  return (
    <div className="flex flex-col items-start gap-1">
      {run.trigger === 'schedule' && (
        <p className="px-1 text-caption text-text-muted">{tr('예약한 작업', 'Scheduled task')}</p>
      )}
      {run.status === 'failed' && <FailedRun run={run} canRetry={canRetry} />}
      {run.status === 'interrupted' && (
        <p className="w-full py-1 text-center text-caption text-text-muted">
          {run.error?.message ?? tr('작업을 중단했어요', 'Task stopped')}
        </p>
      )}
      {countSteps(run) > 0 && <ProcessButton run={run} />}
    </div>
  );
}

function ProcessButton({ run }: { run: RunState }) {
  const { openRun } = useChatActions();
  return (
    <button
      type="button"
      onClick={() => openRun(run.id)}
      className="pressable focus-ring flex min-h-11 items-center gap-1 rounded-md px-1 text-caption font-medium text-text-muted tabular-nums"
    >
      {[
        tr('과정 보기', 'View steps'),
        tr(`${countSteps(run)}단계`, plural(countSteps(run), 'step')),
        formatDuration(run.durationMs ?? 0),
      ].join(' · ')}
      <CaretRightIcon weight="bold" aria-hidden className="size-3" />
    </button>
  );
}

function ProgressCard({
  run,
  isWaiting,
  isOnline,
}: Pick<RunSummaryProps, 'run' | 'isWaiting' | 'isOnline'>) {
  const { openRun } = useChatActions();
  const now = useNow(isOnline);
  const current = run.steps.findLast(({ status }) => status === 'running') ?? run.steps.at(-1);
  const plan = visiblePlan(run.plan);
  const [state, stateLabel] = !isOnline
    ? // 연결되지 않았으면 이미 끝났을 수 있어 "작업 중"이라고 하지 않습니다.
      (['interrupted', tr('확인하는 중', 'Checking')] as const)
    : isWaiting
      ? (['waiting', tr('답을 기다리는 중', 'Waiting for your answer')] as const)
      : (['running', tr('작업 중', 'Working')] as const);
  return (
    <div className="flex w-full flex-col gap-2">
      <RunCard
        state={state}
        stateLabel={stateLabel}
        title={current?.label ?? tr('할 일을 정리했어요', 'Updated the to-do list')}
        elapsed={
          isOnline
            ? formatDuration(Math.max(0, now - run.startedAt))
            : tr('연결되면 알 수 있어요', 'Available once connected')
        }
        steps={tr(`${countSteps(run)}단계`, plural(countSteps(run), 'step'))}
        onOpen={() => openRun(run.id)}
      />
      {plan.length > 0 && (
        <PlanList
          label={tr('할 일', 'To-do')}
          items={plan}
          statusLabels={planStatusLabels}
          className="px-3"
        />
      )}
    </div>
  );
}

function visiblePlan(plan: readonly PlanItem[]): readonly PlanItem[] {
  const current = plan.findIndex(({ status }) => status !== 'completed');
  // 바로 앞에 끝낸 일 하나부터 보여 줍니다.
  const start = Math.min(
    Math.max(0, (current === -1 ? plan.length : current) - 1),
    Math.max(0, plan.length - VISIBLE_PLAN),
  );
  return plan.slice(start, start + VISIBLE_PLAN);
}

function FailedRun({ run, canRetry }: Pick<RunSummaryProps, 'run' | 'canRetry'>) {
  const { sendText, appName, texts } = useChatActions();
  const { error } = run;
  return (
    <Banner
      tone="danger"
      className="w-full"
      title={error?.message ?? tr('작업하지 못했습니다.', 'The task failed.')}
      action={
        canRetry &&
        error?.retryable === true && (
          <Button size="sm" variant="secondary" onClick={() => sendText(RETRY_TEXT)}>
            {tr('다시 시도', 'Try again')}
          </Button>
        )
      }
    >
      {error && nextStep(error, { appName, texts })}
      {error?.code === 'INTERNAL' &&
        tr(` (진단 번호 ${run.id.slice(0, 8)})`, ` (diagnostic number ${run.id.slice(0, 8)})`)}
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
