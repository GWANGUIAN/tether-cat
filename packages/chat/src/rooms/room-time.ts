import { localeTag } from '@tethercat/protocol';

const time = new Intl.DateTimeFormat(localeTag(), { timeStyle: 'short' });
const day = new Intl.DateTimeFormat(localeTag(), { month: 'long', day: 'numeric' });

/** 오늘이면 시각을, 아니면 날짜를 보여 줍니다. */
export function formatRoomTime(timestamp: number, now = new Date()): string {
  const date = new Date(timestamp);
  return date.toDateString() === now.toDateString() ? time.format(date) : day.format(date);
}
