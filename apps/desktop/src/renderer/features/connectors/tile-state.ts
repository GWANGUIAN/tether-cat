import type { ConnectorSummary } from '@tethercat/protocol';
import type { TileStatus } from '@tethercat/ui';
import { t } from '../../../messages/index.js';

/** 공식 문서만 확인한 연동에 붙이는 표시입니다. */
export const unverifiedNote = {
  label: t('connectors.unverified'),
  description: t('connectors.weve-checked-official-documentation'),
};

/** 목록과 자세한 화면에 같은 상태를 보입니다. */
export function tileState({ status, connecting }: ConnectorSummary): {
  status: TileStatus;
  statusLabel: string;
} {
  if (connecting) return { status: 'attention', statusLabel: t('connectors.connecting') };
  switch (status) {
    case 'connected':
      return { status: 'connected', statusLabel: t('connectors.connected') };
    case 'disconnected':
      return { status: 'disconnected', statusLabel: t('connectors.not-connected') };
    case 'auth_required':
      return { status: 'attention', statusLabel: t('connectors.reconnect-needed') };
    case 'error':
      return { status: 'attention', statusLabel: t('connectors.connection-problem') };
  }
}
