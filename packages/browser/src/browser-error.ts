import { AppErrorException, createAppError, type ErrorCode } from '@tethercat/protocol';

/**
 * 에이전트에게 그대로 보여도 되는 오류입니다. Playwright의 오류에는 입력한 값이 들어 있을 수 있어
 * 원래 오류를 붙이거나 그 글을 옮기지 않습니다.
 */
export const browserError = (message: string, code: ErrorCode = 'BROWSER_UNAVAILABLE') =>
  new AppErrorException(createAppError(code, message));

/** Playwright 호출의 실패를 이유만 남긴 오류로 바꿉니다. */
export async function attempt<T>(work: Promise<T>, message: string): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof AppErrorException) throw error;
    throw browserError(message);
  }
}
