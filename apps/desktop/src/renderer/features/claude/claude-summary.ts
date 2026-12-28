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
        label: '확인하는 중',
        detail: '로그인 상태를 확인하고 있어요',
      };
    case 'signed_out':
      return { status: 'attention', label: '로그인 필요', detail: '작업하려면 로그인해 주세요' };
    case 'unavailable':
      return {
        status: 'attention',
        label: '실행할 수 없음',
        detail: 'Claude 실행 파일을 실행하지 못했어요. 앱을 다시 설치해 주세요',
      };
    case 'signed_in': {
      const plan =
        account.plan === undefined ? undefined : (planNames[account.plan] ?? account.plan);
      return {
        status: 'connected',
        label: '로그인됨',
        detail: [account.email, plan].filter(Boolean).join(' · ') || 'Claude 계정',
      };
    }
  }
}
