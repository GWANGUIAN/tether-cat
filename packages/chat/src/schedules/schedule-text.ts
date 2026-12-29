import { describeMoment, type ScheduleRun, type ScheduleSummary } from '@tethercat/protocol';

export const runStatusLabels: Record<ScheduleRun['status'], string> = {
  running: '진행 중',
  done: '완료',
  failed: '실패',
  interrupted: '중단',
  skipped: '건너뜀',
};

/** 예: "다음 실행: 1월 5일 (화) 오전 8:00" */
export function describeNext({ enabled, stopped, nextRunAt, timeZone }: ScheduleSummary): string {
  if (stopped) return '연달아 실패해 멈췄어요';
  if (!enabled) return '꺼져 있어요';
  return nextRunAt === undefined
    ? '실행을 마쳤어요'
    : `다음 실행: ${describeMoment(nextRunAt, timeZone)}`;
}
