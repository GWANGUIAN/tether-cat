import type { TileStatus } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { t } from '../../../messages/index.js';

const planNames: Record<string, string> = { pro: 'Pro', max: 'Max', ultra: 'Ultra', team: 'Team' };

export function claudeSummary({ account }: AppState['claude']): {
  status: TileStatus;
  label: string;
  detail: string;
} {
  switch (account.status) {
    case 'checking':
      return {
        status: 'disconnected',
        label: t('claude.checking'),
        detail: t('claude.checking-your-sign-in-status'),
      };
    case 'signed_out':
      return {
        status: 'attention',
        label: t('claude.sign-in-needed'),
        detail: t('claude.sign-in-to-start-working'),
      };
    case 'unavailable':
      return {
        status: 'attention',
        label: t('claude.cant-run'),
        detail: t('claude.couldnt-run-claude-executable-please'),
      };
    case 'signed_in': {
      const plan =
        account.plan === undefined ? undefined : (planNames[account.plan] ?? account.plan);
      return {
        status: 'connected',
        label: t('claude.signed-in'),
        detail: [account.email, plan].filter(Boolean).join(' · ') || t('claude.claude-account'),
      };
    }
  }
}
