import { localeTag } from '@tethercat/i18n';
import { t } from '../messages/index.js';

const time = new Intl.DateTimeFormat(localeTag(), { timeStyle: 'short' });
const day = new Intl.DateTimeFormat(localeTag(), { month: 'long', day: 'numeric' });
const fullDate = new Intl.DateTimeFormat(localeTag(), { dateStyle: 'long' });

/** 오늘이면 시각을, 어제면 "어제"를, 그 전이면 날짜를 보여 줍니다. 해가 다르면 연도도 적습니다. */
export function formatRoomTime(timestamp: number, now = new Date()): string {
  const date = new Date(timestamp);
  if (date.toDateString() === now.toDateString()) return time.format(date);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return t('rooms.yesterday');
  return (date.getFullYear() === now.getFullYear() ? day : fullDate).format(date);
}
