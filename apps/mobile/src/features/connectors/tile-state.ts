import type { ConnectorSummary } from '@tethercat/protocol';
import type { TileStatus } from '@tethercat/ui';

/** 공식 문서만 확인한 연동에 붙이는 표시입니다. */
export const unverifiedNote = {
  label: '확인 전',
  description: '공식 문서만 확인했고, 실제 계정으로는 아직 연결해 보지 않은 연동이에요.',
};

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
