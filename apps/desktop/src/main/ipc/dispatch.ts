import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { IpcResult } from '../../shared/ipc-contract.js';
import type { DiagnosticLog } from '../diagnostic-log.js';
import type { IpcHandler } from './handlers.js';
import { t } from '../../messages/index.js';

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
      error: createAppError('INTERNAL', t('ipc.something-went-wrong-check-diagnostic')),
    };
  }
}
