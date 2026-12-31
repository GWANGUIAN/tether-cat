import { tr } from '@tethercat/protocol';

export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return tr(`${hours}시간 ${minutes % 60}분`, `${hours}h ${minutes % 60}m`);
  return minutes > 0
    ? tr(`${minutes}분 ${seconds % 60}초`, `${minutes}m ${seconds % 60}s`)
    : tr(`${seconds}초`, `${seconds}s`);
}
