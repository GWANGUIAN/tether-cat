import type { AppState, PageId } from '../../../shared/app-state.js';
import { type ConnectionSummary, connectionSummary } from '../../../shared/connection-summary.js';
import { t } from '../../../messages/index.js';

/** 목록 아래에 보이는 연결 상태와, 누르면 여는 설정 화면입니다. */
export function phoneStatus(state: AppState): {
  level: ConnectionSummary['level'] | 'idle';
  text: string;
  page: PageId;
} {
  const summary = connectionSummary(state);
  if (summary.level !== 'ready') return { ...summary, page: 'status' };
  if (state.devices.length === 0) {
    return {
      level: 'idle',
      text: t('rooms.no-phones-connected'),
      page: 'devices',
    };
  }
  return state.devices.some(({ online }) => online)
    ? { level: 'ready', text: t('rooms.phone-connected'), page: 'devices' }
    : { level: 'idle', text: t('rooms.no-phones-online'), page: 'devices' };
}
