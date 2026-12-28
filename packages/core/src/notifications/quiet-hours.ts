import type { NotificationSettings } from '@tethercat/protocol';

/** 폰이 있는 곳의 시각으로 방해 금지 시간인지 확인합니다. */
export function isQuiet(quietHours: NotificationSettings['quietHours'], now: number): boolean {
  if (!quietHours) return false;
  const { start, end, timeZone } = quietHours;
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const read = (type: 'hour' | 'minute') =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const minute = read('hour') * 60 + read('minute');
  // 밤 10시부터 아침 7시까지처럼 자정을 넘기기도 합니다.
  return start <= end ? minute >= start && minute < end : minute >= start || minute < end;
}
