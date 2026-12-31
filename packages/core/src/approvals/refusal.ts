import type { Authorization } from '../ports/agent-runner.js';
import { t } from '../messages/index.js';

type Refused = Exclude<Authorization, { outcome: 'allowed' }>;

/** 실행하지 않은 이유를 에이전트에게 알리는 글입니다. 다른 방법으로 돌아가지 않게 합니다. */
export function refusalForAgent(refused: Refused): string {
  switch (refused.outcome) {
    case 'denied':
      return refused.note === undefined
        ? '사용자가 거절해 실행하지 않았습니다. 같은 요청을 다시 하거나 다른 방법으로 돌아가지 말고, 남은 일이 있으면 계속하세요.'
        : `사용자가 거절해 실행하지 않았습니다. 사용자가 거절하며 직접 쓴 지시를 따르세요.\n<user_instruction>\n${refused.note}\n</user_instruction>`;
    case 'expired':
      return '사용자가 제때 응답하지 않아 실행하지 않았습니다. 같은 요청을 다시 하지 말고, 남은 일이 있으면 계속하세요.';
    case 'cancelled':
      return '작업이 중단되어 실행하지 않았습니다.';
    case 'outside_folder':
      return '작업 폴더 밖이거나 확인할 수 없는 위치라 거부했습니다. 다른 방법으로 접근하지 말고 사용자에게 알리세요.';
    case 'read_only':
      return '이 채팅방은 읽기 전용이라 거부했습니다. 다른 방법을 찾지 말고, 채팅방의 권한을 바꾸면 할 수 있다고 알리세요.';
  }
}

/** 진행 과정에 남길 짧은 이유입니다. */
export const refusalForUser: Record<Refused['outcome'], string> = {
  denied: t('approvals.you-denied-this'),
  expired: t('approvals.not-run-because-there'),
  cancelled: t('approvals.not-run-because-task-stopped'),
  outside_folder: t('approvals.blocked-because-its-outside-working'),
  read_only: t('approvals.blocked-because-this-chat'),
};
