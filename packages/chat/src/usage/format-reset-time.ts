import { localeTag, tr } from '@tethercat/protocol';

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
  return tr(
    `${isToday ? '' : `${day.format(date)} `}${time.format(date)}에 초기화돼요`,
    `Resets ${isToday ? 'at ' : `${day.format(date)}, `}${time.format(date)}`,
  );
}
