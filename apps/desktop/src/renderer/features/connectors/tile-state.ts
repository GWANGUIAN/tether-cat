import { tr } from '@tethercat/i18n';
import type { ConnectorSummary } from '@tethercat/protocol';
import type { TileStatus } from '@tethercat/ui';

/** 공식 문서만 확인한 연동에 붙이는 표시입니다. */
export const unverifiedNote = {
  label: tr('확인 전', 'Unverified'),
  description: tr(
    '공식 문서만 확인했고, 실제 계정으로는 아직 연결해 보지 않은 연동이에요.',
    'We’ve checked the official documentation for this connector, but haven’t tried it with a real account yet.',
  ),
};

/** 목록과 자세한 화면에 같은 상태를 보입니다. */
export function tileState({ status, connecting }: ConnectorSummary): {
  status: TileStatus;
  statusLabel: string;
} {
  if (connecting) return { status: 'attention', statusLabel: tr('연결하는 중', 'Connecting') };
  switch (status) {
    case 'connected':
      return { status: 'connected', statusLabel: tr('연결됨', 'Connected') };
    case 'disconnected':
      return { status: 'disconnected', statusLabel: tr('연결 안 됨', 'Not connected') };
    case 'auth_required':
      return { status: 'attention', statusLabel: tr('다시 연결 필요', 'Reconnect needed') };
    case 'error':
      return { status: 'attention', statusLabel: tr('연결 문제', 'Connection problem') };
  }
}
