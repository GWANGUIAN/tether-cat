import { type AppError, AppErrorException, type ErrorCode } from '@tethercat/protocol';
import type { ChatActions } from './chat-actions.js';

export function errorMessage(error: unknown): string {
  return error instanceof AppErrorException
    ? error.appError.message
    : '문제가 생겼습니다. 잠시 뒤 다시 해 주세요.';
}

const nextSteps: Record<Exclude<ErrorCode, 'CLAUDE_LOGIN_REQUIRED'>, string> = {
  PC_OFFLINE: 'PC가 켜져 있고 인터넷에 연결됐는지 확인해 주세요.',
  USAGE_LIMIT: '한도가 초기화된 뒤 다시 시도해 주세요.',
  RUN_FAILED: '다시 시도하면 하던 대화에 이어서 작업합니다.',
  RUN_TIMEOUT: '일을 나눠서 부탁하거나 다시 시도해 주세요.',
  REQUEST_EXPIRED: '이미 끝난 요청입니다. 필요하면 다시 부탁해 주세요.',
  PAIRING_FAILED: 'PC에서 새 QR을 만들어 다시 연결해 주세요.',
  PERMISSION_DENIED: 'PC의 폴더 설정에서 권한을 확인해 주세요.',
  PATH_NOT_ALLOWED: 'PC의 폴더 설정에서 쓸 수 있는 폴더인지 확인해 주세요.',
  CONNECTOR_AUTH_REQUIRED: '연동에 다시 로그인한 뒤 시도해 주세요.',
  CONNECTOR_NOT_FOUND_IN_ACCOUNT:
    '브라우저에서 PC와 같은 Claude 계정으로 로그인했는지 확인해 주세요.',
  BROWSER_UNAVAILABLE: 'PC에 브라우저가 설치돼 있는지 확인해 주세요.',
  VERSION_MISMATCH: 'PC와 폰의 앱을 모두 최신 버전으로 바꿔 주세요.',
  SCHEDULE_SKIPPED: '설정의 예약에서 지금 실행하거나, 늦게라도 실행하게 바꿀 수 있어요.',
  SCHEDULE_STOPPED: '위의 실패 이유를 고친 뒤 설정의 예약에서 다시 켜 주세요.',
  INVALID_INPUT: '내용을 고쳐서 다시 보내 주세요.',
  NOT_FOUND: '폴더나 채팅방이 PC에 남아 있는지 확인해 주세요.',
  INTERNAL: 'PC 앱을 껐다 켠 뒤에도 계속되면 진단 로그를 확인해 주세요.',
};

/** 오류마다 사용자가 다음에 할 일입니다. 오류의 원인은 `AppError.message`에 있습니다. */
export const nextStep = (
  { code }: Pick<AppError, 'code'>,
  { appName, texts }: Pick<ChatActions, 'appName' | 'texts'>,
): string =>
  texts.nextSteps?.[code] ??
  (code === 'CLAUDE_LOGIN_REQUIRED'
    ? `PC의 ${appName}에서 Claude에 로그인한 뒤 다시 시도해 주세요.`
    : nextSteps[code]);
