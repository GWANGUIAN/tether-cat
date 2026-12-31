import { isActiveStatus, roomStatuses } from '@tethercat/chat';
import type { RoomStatus } from '@tethercat/protocol';
import type { MascotState } from '@tethercat/ui';
import type { ConnectionSummary } from '../connection/index.js';
import { t } from '../../messages/index.js';

/** 채팅 머리글에 보일 상태입니다. */
export function headerStatus(
  status: RoomStatus,
  connection: ConnectionSummary,
): { state: MascotState; text: string } {
  if (connection.status === 'online') return roomStatuses[status];
  if (connection.isNoticeable) return { state: 'offline', text: connection.text };
  // 저장된 "작업 중"은 이미 끝났을 수 있어 확인하기 전에는 그대로 보이지 않습니다.
  return isActiveStatus(status)
    ? { state: 'idle', text: t('chat.checking') }
    : roomStatuses[status];
}
