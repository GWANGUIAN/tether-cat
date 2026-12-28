import { AppErrorException } from '@tethercat/protocol';

export function errorMessage(error: unknown): string {
  return error instanceof AppErrorException
    ? error.appError.message
    : '문제가 생겼습니다. 잠시 뒤 다시 해 주세요.';
}
