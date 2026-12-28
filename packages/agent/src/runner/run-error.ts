import type { SDKRateLimitInfo } from '@anthropic-ai/claude-agent-sdk';
import { type AppError, createAppError } from '@tethercat/protocol';

const loginErrors = new Set([
  'authentication_failed',
  'oauth_org_not_allowed',
  'account_on_hold',
  'verification_required',
]);

/** SDK의 오류 종류를 앱의 오류로 바꿉니다. 원래 문구는 화면에 보내지 않습니다. */
export function toRunError(kind: string | undefined, limit?: SDKRateLimitInfo): AppError {
  if (kind !== undefined && loginErrors.has(kind)) {
    return createAppError('CLAUDE_LOGIN_REQUIRED', 'PC에서 Claude에 로그인해 주세요.');
  }
  if (kind === 'rate_limit' || kind === 'billing_error') {
    const resetsAt = limit?.status === 'rejected' ? limit.resetsAt : undefined;
    return createAppError(
      'USAGE_LIMIT',
      resetsAt === undefined
        ? 'Claude 사용 한도에 도달했습니다. 잠시 뒤 다시 시도해 주세요.'
        : `Claude 사용 한도에 도달했습니다. ${formatTime(resetsAt)}에 초기화됩니다.`,
    );
  }
  if (kind === 'overloaded' || kind === 'server_error') {
    return createAppError(
      'RUN_FAILED',
      'Claude가 지금 응답하지 못합니다. 잠시 뒤 다시 시도해 주세요.',
    );
  }
  if (kind === 'model_not_found') {
    return createAppError('RUN_FAILED', '고른 모델을 쓸 수 없습니다. 다른 모델을 골라 주세요.');
  }
  return createAppError('RUN_FAILED', '작업을 끝내지 못했습니다. 다시 시도해 주세요.');
}

/** SDK는 초 단위로 알려 줍니다. */
function formatTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
