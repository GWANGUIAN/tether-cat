import { describeMoment, type ScheduleRun, type ScheduleSummary } from '@tethercat/protocol';
import { t } from '../messages/index.js';

export const runStatusLabels: Record<ScheduleRun['status'], string> = {
  running: t('schedules.in-progress'),
  done: t('schedules.done'),
  failed: t('schedules.failed'),
  interrupted: t('schedules.stopped'),
  skipped: t('schedules.skipped'),
};

/** 예: "다음 실행: 1월 5일 (화) 오전 8:00" */
export function describeNext({ enabled, stopped, nextRunAt, timeZone }: ScheduleSummary): string {
  if (stopped) return t('schedules.paused-after-repeated-failures');
  if (!enabled) return t('schedules.off');
  return nextRunAt === undefined
    ? t('schedules.finished')
    : t('schedules.next-run-time', { time: describeMoment(nextRunAt, timeZone) });
}
