import { type AppError, AppErrorException, type ErrorCode } from '@tethercat/protocol';
import type { ChatActions } from './chat-actions.js';
import { t } from './messages/index.js';

export function errorMessage(error: unknown): string {
  return error instanceof AppErrorException
    ? error.appError.message
    : t('errors.something-went-wrong-please-try');
}

const nextSteps: Record<Exclude<ErrorCode, 'CLAUDE_LOGIN_REQUIRED'>, string> = {
  PC_OFFLINE: t('errors.check-that-your-pc'),
  USAGE_LIMIT: t('errors.try-again-after-your-limit'),
  RUN_FAILED: t('errors.try-again-to-pick-up'),
  RUN_TIMEOUT: t('errors.split-task-into-smaller-ones'),
  REQUEST_EXPIRED: t('errors.this-request-is-already-closed'),
  PAIRING_FAILED: t('errors.create-new-qr'),
  PERMISSION_DENIED: t('errors.check-permission-in-folder-settings'),
  PATH_NOT_ALLOWED: t('errors.check-in-folder-settings'),
  CONNECTOR_AUTH_REQUIRED: t('errors.sign-in-to-connector-again'),
  CONNECTOR_NOT_FOUND_IN_ACCOUNT: t('errors.check-that-your-browser'),
  BROWSER_UNAVAILABLE: t('errors.check-that-browser-is-installed'),
  VERSION_MISMATCH: t('errors.update-apps-on-both'),
  SCHEDULE_SKIPPED: t('errors.in-settings-schedules'),
  SCHEDULE_STOPPED: t('errors.fix-cause-above-then-turn'),
  INVALID_INPUT: t('errors.edit-message-and-send'),
  NOT_FOUND: t('errors.check-that-folder-or-chat'),
  INTERNAL: t('errors.if-it-still-happens-after'),
};

/** 오류마다 사용자가 다음에 할 일입니다. 오류의 원인은 `AppError.message`에 있습니다. */
export const nextStep = (
  { code }: Pick<AppError, 'code'>,
  { appName, texts }: Pick<ChatActions, 'appName' | 'texts'>,
): string =>
  texts.nextSteps?.[code] ??
  (code === 'CLAUDE_LOGIN_REQUIRED' ? t('errors.sign-in-to-claude', { appName }) : nextSteps[code]);
