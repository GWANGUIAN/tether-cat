import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { IpcResult } from '../../shared/ipc-contract.js';
import type { DiagnosticLog } from '../diagnostic-log.js';
import type { IpcHandler } from './handlers.js';

/** 요청 하나를 실행하고 결과나 오류를 돌려줍니다. 던지지 않습니다. */
export async function dispatch(
  method: string,
  handler: IpcHandler,
  input: unknown,
  log: DiagnosticLog,
): Promise<IpcResult> {
  try {
    return { ok: true, value: await handler(input) };
  } catch (error) {
    if (error instanceof AppErrorException) {
      log.write('ipc.refused', { method, code: error.appError.code });
      return { ok: false, error: error.appError };
    }
    log.writeError(`ipc.failed method=${method}`, error);
    return {
      ok: false,
      error: createAppError(
        'INTERNAL',
        tr(
          '문제가 생겼습니다. 설정의 진단 로그를 확인해 주세요.',
          'Something went wrong. Check the diagnostic log in Settings.',
        ),
      ),
    };
  }
}
