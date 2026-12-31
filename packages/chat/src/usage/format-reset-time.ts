import { localeTag } from '@tethercat/i18n';
import { t } from '../messages/index.js';

const time = new Intl.DateTimeFormat(localeTag(), { timeStyle: 'short' });
const day = new Intl.DateTimeFormat(localeTag(), {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
});

/** 예: "오후 3:00에 초기화돼요", "1월 5일 (월) 오후 3:00에 초기화돼요" */
export function formatResetTime(resetsAt: number, now = new Date()): string {
  const date = new Date(resetsAt);
  const isToday = date.toDateString() === now.toDateString();
  return isToday
    ? t('usage.resets-at-time', { time: time.format(date) })
    : t('usage.resets-day-time', { day: day.format(date), time: time.format(date) });
}
