import type { SDKRateLimitInfo } from '@anthropic-ai/claude-agent-sdk';
import { localeTag } from '@tethercat/i18n';
import { type AppError, createAppError } from '@tethercat/protocol';
import { t } from '../messages/index.js';

const loginErrors = new Set([
  'authentication_failed',
  'oauth_org_not_allowed',
  'account_on_hold',
  'verification_required',
]);

/** SDK의 오류 종류를 앱의 오류로 바꿉니다. 원래 문구는 화면에 보내지 않습니다. */
export function toRunError(kind: string | undefined, limit?: SDKRateLimitInfo): AppError {
  if (kind !== undefined && loginErrors.has(kind)) {
    return createAppError('CLAUDE_LOGIN_REQUIRED', t('runner.sign-in-to-claude'));
  }
  if (kind === 'rate_limit' || kind === 'billing_error') {
    const resetsAt = limit?.status === 'rejected' ? limit.resetsAt : undefined;
    return createAppError(
      'USAGE_LIMIT',
      resetsAt === undefined
        ? t('runner.youve-reached-your-claude-usage')
        : t('runner.youve-reached-your-claude-usage-limit', { time: formatTime(resetsAt) }),
    );
  }
  if (kind === 'overloaded' || kind === 'server_error') {
    return createAppError('RUN_FAILED', t('runner.claude-cant-respond-right-now'));
  }
  if (kind === 'model_not_found') {
    return createAppError('RUN_FAILED', t('runner.selected-model-isnt-available-choose'));
  }
  return createAppError('RUN_FAILED', t('runner.couldnt-finish-task-please-try'));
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
