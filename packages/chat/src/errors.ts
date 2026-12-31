import { tr } from '@tethercat/i18n';
import { type AppError, AppErrorException, type ErrorCode } from '@tethercat/protocol';
import type { ChatActions } from './chat-actions.js';

export function errorMessage(error: unknown): string {
  return error instanceof AppErrorException
    ? error.appError.message
    : tr(
        '문제가 생겼습니다. 잠시 뒤 다시 해 주세요.',
        'Something went wrong. Please try again shortly.',
      );
}

const nextSteps: Record<Exclude<ErrorCode, 'CLAUDE_LOGIN_REQUIRED'>, string> = {
  PC_OFFLINE: tr(
    'PC가 켜져 있고 인터넷에 연결됐는지 확인해 주세요.',
    'Check that your PC is on and connected to the internet.',
  ),
  USAGE_LIMIT: tr('한도가 초기화된 뒤 다시 시도해 주세요.', 'Try again after your limit resets.'),
  RUN_FAILED: tr(
    '다시 시도하면 하던 대화에 이어서 작업합니다.',
    'Try again to pick up where the chat left off.',
  ),
  RUN_TIMEOUT: tr(
    '일을 나눠서 부탁하거나 다시 시도해 주세요.',
    'Split the task into smaller ones or try again.',
  ),
  REQUEST_EXPIRED: tr(
    '이미 끝난 요청입니다. 필요하면 다시 부탁해 주세요.',
    'This request is already closed. Ask again if you still need it.',
  ),
  PAIRING_FAILED: tr(
    'PC에서 새 QR을 만들어 다시 연결해 주세요.',
    'Create a new QR on your PC and connect again.',
  ),
  PERMISSION_DENIED: tr(
    'PC의 폴더 설정에서 권한을 확인해 주세요.',
    'Check the permission in the folder settings on your PC.',
  ),
  PATH_NOT_ALLOWED: tr(
    'PC의 폴더 설정에서 쓸 수 있는 폴더인지 확인해 주세요.',
    'Check in the folder settings on your PC that this folder is available.',
  ),
  CONNECTOR_AUTH_REQUIRED: tr(
    '연동에 다시 로그인한 뒤 시도해 주세요.',
    'Sign in to the connector again and retry.',
  ),
  CONNECTOR_NOT_FOUND_IN_ACCOUNT: tr(
    '브라우저에서 PC와 같은 Claude 계정으로 로그인했는지 확인해 주세요.',
    'Check that your browser is signed in to the same Claude account as your PC.',
  ),
  BROWSER_UNAVAILABLE: tr(
    'PC에 브라우저가 설치돼 있는지 확인해 주세요.',
    'Check that a browser is installed on your PC.',
  ),
  VERSION_MISMATCH: tr(
    'PC와 폰의 앱을 모두 최신 버전으로 바꿔 주세요.',
    'Update the apps on both your PC and phone to the latest version.',
  ),
  SCHEDULE_SKIPPED: tr(
    '설정의 예약에서 지금 실행하거나, 늦게라도 실행하게 바꿀 수 있어요.',
    'In Settings > Schedules, you can run it now or let it run late.',
  ),
  SCHEDULE_STOPPED: tr(
    '위의 실패 이유를 고친 뒤 설정의 예약에서 다시 켜 주세요.',
    'Fix the cause above, then turn it back on in Settings > Schedules.',
  ),
  INVALID_INPUT: tr('내용을 고쳐서 다시 보내 주세요.', 'Edit the message and send it again.'),
  NOT_FOUND: tr(
    '폴더나 채팅방이 PC에 남아 있는지 확인해 주세요.',
    'Check that the folder or chat still exists on your PC.',
  ),
  INTERNAL: tr(
    'PC 앱을 껐다 켠 뒤에도 계속되면 진단 로그를 확인해 주세요.',
    'If it still happens after restarting the PC app, check the diagnostic log.',
  ),
};

/** 오류마다 사용자가 다음에 할 일입니다. 오류의 원인은 `AppError.message`에 있습니다. */
export const nextStep = (
  { code }: Pick<AppError, 'code'>,
  { appName, texts }: Pick<ChatActions, 'appName' | 'texts'>,
): string =>
  texts.nextSteps?.[code] ??
  (code === 'CLAUDE_LOGIN_REQUIRED'
    ? tr(
        `PC의 ${appName}에서 Claude에 로그인한 뒤 다시 시도해 주세요.`,
        `Sign in to Claude in ${appName} on your PC, then try again.`,
      )
    : nextSteps[code]);
