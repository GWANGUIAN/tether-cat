import { tr } from '@tethercat/i18n';
import { describeMoment, type ScheduleRun, type ScheduleSummary } from '@tethercat/protocol';

export const runStatusLabels: Record<ScheduleRun['status'], string> = {
  running: tr('진행 중', 'In progress'),
  done: tr('완료', 'Done'),
  failed: tr('실패', 'Failed'),
  interrupted: tr('중단', 'Stopped'),
  skipped: tr('건너뜀', 'Skipped'),
};

/** 예: "다음 실행: 1월 5일 (화) 오전 8:00" */
export function describeNext({ enabled, stopped, nextRunAt, timeZone }: ScheduleSummary): string {
  if (stopped) return tr('연달아 실패해 멈췄어요', 'Paused after repeated failures');
  if (!enabled) return tr('꺼져 있어요', 'Off');
  return nextRunAt === undefined
    ? tr('실행을 마쳤어요', 'Finished')
    : tr(
        `다음 실행: ${describeMoment(nextRunAt, timeZone)}`,
        `Next run: ${describeMoment(nextRunAt, timeZone)}`,
      );
}
