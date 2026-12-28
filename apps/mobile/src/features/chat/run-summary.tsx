import type { RunState } from '@tethercat/protocol';
import { RunCard } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { formatDuration } from './format-duration.js';

const labels = {
  running: '작업 중',
  done: '완료',
  failed: '실패',
  interrupted: '중단됨',
} as const;

/** 단계가 없는 작업의 제목입니다. */
const titles = {
  running: '요청을 살펴보는 중',
  done: '답변했어요',
  failed: '작업하지 못했어요',
  interrupted: '작업을 중단했어요',
} as const;

export function RunSummary({ run, synced }: { run: RunState; synced: boolean }) {
  const isRunning = run.status === 'running';
  const now = useNow(isRunning && synced);
  // 연결되지 않았으면 이미 끝났을 수 있어 "작업 중"이라고 하지 않습니다.
  const isUnknown = isRunning && !synced;
  const elapsed = run.durationMs ?? Math.max(0, now - run.startedAt);
  return (
    <RunCard
      state={isUnknown ? 'interrupted' : run.status}
      stateLabel={isUnknown ? '확인 필요' : labels[run.status]}
      title={run.error?.message ?? run.steps.at(-1)?.label ?? titles[run.status]}
      elapsed={isUnknown ? '연결되면 알 수 있어요' : formatDuration(elapsed)}
      steps={`${run.steps.length}단계`}
    />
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
