import { t } from '../messages/index.js';

export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return t('runs.hours-h-minutes-m', { hours, minutes: minutes % 60 });
  return minutes > 0
    ? t('runs.minutes-m-seconds-s', { minutes, seconds: seconds % 60 })
    : t('runs.seconds-s', { seconds });
}
