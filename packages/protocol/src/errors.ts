import { z } from 'zod';

export const errorCodeSchema = z.enum([
  'PC_OFFLINE',
  'CLAUDE_LOGIN_REQUIRED',
  'USAGE_LIMIT',
  'RUN_FAILED',
  'RUN_TIMEOUT',
  'REQUEST_EXPIRED',
  'PAIRING_FAILED',
  'PERMISSION_DENIED',
  'PATH_NOT_ALLOWED',
  'CONNECTOR_AUTH_REQUIRED',
  'CONNECTOR_NOT_FOUND_IN_ACCOUNT',
  'BROWSER_UNAVAILABLE',
  'VERSION_MISMATCH',
  'SCHEDULE_SKIPPED',
  'SCHEDULE_STOPPED',
  'INVALID_INPUT',
  'NOT_FOUND',
  'INTERNAL',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorActionSchema = z.enum([
  'wait_for_pc',
  'login_on_pc',
  'retry',
  'request_again',
  'open_permissions',
  'open_workspaces',
  'reconnect_connector',
  'check_browser',
  'update_app',
  'open_schedules',
]);
export type ErrorAction = z.infer<typeof errorActionSchema>;

/** 오류 코드마다 다시 시도할 수 있는지와 사용자가 할 수 있는 행동을 정합니다. */
const errorPolicies: Record<ErrorCode, { retryable: boolean; action?: ErrorAction }> = {
  PC_OFFLINE: { retryable: true, action: 'wait_for_pc' },
  CLAUDE_LOGIN_REQUIRED: { retryable: true, action: 'login_on_pc' },
  USAGE_LIMIT: { retryable: true, action: 'retry' },
  RUN_FAILED: { retryable: true, action: 'retry' },
  RUN_TIMEOUT: { retryable: true, action: 'retry' },
  REQUEST_EXPIRED: { retryable: false, action: 'request_again' },
  PAIRING_FAILED: { retryable: false, action: 'request_again' },
  PERMISSION_DENIED: { retryable: false, action: 'open_permissions' },
  PATH_NOT_ALLOWED: { retryable: false, action: 'open_workspaces' },
  CONNECTOR_AUTH_REQUIRED: { retryable: true, action: 'reconnect_connector' },
  CONNECTOR_NOT_FOUND_IN_ACCOUNT: { retryable: true, action: 'reconnect_connector' },
  BROWSER_UNAVAILABLE: { retryable: true, action: 'check_browser' },
  VERSION_MISMATCH: { retryable: false, action: 'update_app' },
  SCHEDULE_SKIPPED: { retryable: false, action: 'open_schedules' },
  SCHEDULE_STOPPED: { retryable: false, action: 'open_schedules' },
  INVALID_INPUT: { retryable: false },
  NOT_FOUND: { retryable: false },
  INTERNAL: { retryable: false },
};

export const appErrorSchema = z.object({
  // 상대가 더 새 버전이라 모르는 코드를 보내도 안내 문구는 보여 줄 수 있게 합니다.
  code: errorCodeSchema.catch('INTERNAL'),
  message: z.string(),
  retryable: z.boolean(),
  action: errorActionSchema.optional().catch(undefined),
});
export type AppError = z.infer<typeof appErrorSchema>;

/** 예상한 실패를 던질 때 씁니다. `message`는 사용자에게 보이므로 비밀 값을 넣지 않습니다. */
export class AppErrorException extends Error {
  override readonly name = 'AppErrorException';

  constructor(readonly appError: AppError) {
    super(`${appError.code}: ${appError.message}`);
  }
}

export function createAppError(code: ErrorCode, message: string): AppError {
  return { code, message, ...errorPolicies[code] };
}
