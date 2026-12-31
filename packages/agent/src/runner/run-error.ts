import type { SDKRateLimitInfo } from '@anthropic-ai/claude-agent-sdk';
import { localeTag, tr } from '@tethercat/i18n';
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
    return createAppError(
      'CLAUDE_LOGIN_REQUIRED',
      tr('PC에서 Claude에 로그인해 주세요.', 'Sign in to Claude on your PC.'),
    );
  }
  if (kind === 'rate_limit' || kind === 'billing_error') {
    const resetsAt = limit?.status === 'rejected' ? limit.resetsAt : undefined;
    return createAppError(
      'USAGE_LIMIT',
      resetsAt === undefined
        ? tr(
            'Claude 사용 한도에 도달했습니다. 잠시 뒤 다시 시도해 주세요.',
            'You’ve reached your Claude usage limit. Please try again later.',
          )
        : tr(
            `Claude 사용 한도에 도달했습니다. ${formatTime(resetsAt)}에 초기화됩니다.`,
            `You’ve reached your Claude usage limit. It resets on ${formatTime(resetsAt)}.`,
          ),
    );
  }
  if (kind === 'overloaded' || kind === 'server_error') {
    return createAppError(
      'RUN_FAILED',
      tr(
        'Claude가 지금 응답하지 못합니다. 잠시 뒤 다시 시도해 주세요.',
        'Claude can’t respond right now. Please try again shortly.',
      ),
    );
  }
  if (kind === 'model_not_found') {
    return createAppError(
      'RUN_FAILED',
      tr(
        '고른 모델을 쓸 수 없습니다. 다른 모델을 골라 주세요.',
        'The selected model isn’t available. Choose another model.',
      ),
    );
  }
  return createAppError(
    'RUN_FAILED',
    tr(
      '작업을 끝내지 못했습니다. 다시 시도해 주세요.',
      'Couldn’t finish the task. Please try again.',
    ),
  );
}

/** SDK는 초 단위로 알려 줍니다. */
function formatTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString(localeTag(), {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
