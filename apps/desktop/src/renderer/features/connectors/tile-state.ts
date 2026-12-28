import type { ConnectorSummary } from '@tethercat/protocol';
import type { TileStatus } from '@tethercat/ui';

/** 목록과 자세한 화면에 같은 상태를 보입니다. */
export function tileState({ status, connecting }: ConnectorSummary): {
  status: TileStatus;
  statusLabel: string;
} {
  if (connecting) return { status: 'attention', statusLabel: '연결하는 중' };
  switch (status) {
    case 'connected':
      return { status: 'connected', statusLabel: '연결됨' };
    case 'disconnected':
      return { status: 'disconnected', statusLabel: '연결 안 됨' };
    case 'auth_required':
      return { status: 'attention', statusLabel: '다시 연결 필요' };
    case 'error':
      return { status: 'attention', statusLabel: '연결 문제' };
  }
}
