import { tr } from '@tethercat/protocol';
import type { TileStatus } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';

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
        label: tr('확인하는 중', 'Checking'),
        detail: tr('로그인 상태를 확인하고 있어요', 'Checking your sign-in status'),
      };
    case 'signed_out':
      return {
        status: 'attention',
        label: tr('로그인 필요', 'Sign-in needed'),
        detail: tr('작업하려면 로그인해 주세요', 'Sign in to start working'),
      };
    case 'unavailable':
      return {
        status: 'attention',
        label: tr('실행할 수 없음', 'Can’t run'),
        detail: tr(
          'Claude 실행 파일을 실행하지 못했어요. 앱을 다시 설치해 주세요',
          'Couldn’t run the Claude executable. Please reinstall the app',
        ),
      };
    case 'signed_in': {
      const plan =
        account.plan === undefined ? undefined : (planNames[account.plan] ?? account.plan);
      return {
        status: 'connected',
        label: tr('로그인됨', 'Signed in'),
        detail:
          [account.email, plan].filter(Boolean).join(' · ') || tr('Claude 계정', 'Claude account'),
      };
    }
  }
}
