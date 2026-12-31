import type { TileStatus } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';
import { t } from '../../../messages/index.js';

const summaries: Record<
  Exclude<AppState['relay']['status'], 'secrets_unavailable'>,
  { status: TileStatus; label: string; detail: string }
> = {
  unregistered: {
    status: 'attention',
    label: t('relay.registration-needed'),
    detail: t('relay.register-this-pc-to-connect'),
  },
  locked: {
    status: 'attention',
    label: t('relay.register-again'),
    detail: t('relay.cant-read-saved-device-key'),
  },
  connecting: {
    status: 'disconnected',
    label: t('relay.connecting'),
    detail: t('relay.one-moment-please'),
  },
  connected: {
    status: 'connected',
    label: t('relay.connected'),
    detail: t('relay.your-phone-can-find'),
  },
  disconnected: {
    status: 'disconnected',
    label: t('relay.disconnected'),
    detail: t('relay.reconnects-automatically-when-internet'),
  },
  rejected: {
    status: 'attention',
    label: t('relay.register-again'),
    detail: t('relay.relay-server-has-no-registration'),
  },
};

export const relaySummary = ({ app, relay: { status } }: Pick<AppState, 'app' | 'relay'>) =>
  status === 'secrets_unavailable'
    ? { status: 'attention' as const, ...platformWords[app.platform].secretsUnavailable }
    : summaries[status];
