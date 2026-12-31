import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError, type PhoneRequest } from '@tethercat/protocol';
import { createId } from '../bytes.js';
import type { LinkLog } from '../log.js';
import type { RequestLedger, RequestOutcome } from './request-ledger.js';

/**
 * 여러 번 실행해도 결과가 같아 기록하지 않습니다. `my_info.read`의 결과에는 값이, `connector.link`의
 * 결과에는 승인 화면의 주소가 들어 있어 남기면 안 됩니다.
 * `file.write`는 이미 받은 조각이면 다시 쓰지 않습니다.
 */
const repeatableTypes: ReadonlySet<PhoneRequest['type']> = new Set([
  'room.history',
  'room.search',
  'room.view',
  'usage.read',
  'notification.update',
  'notification.open',
  'my_info.read',
  'connector.link',
  'connector.check',
  'file.write',
  'schedule.history',
]);

/** 같은 요청을 여러 번 받아도 한 번만 실행하고 같은 결과를 돌려줍니다. */
export class RequestExecutor {
  readonly #ledger: RequestLedger;
  readonly #log: LinkLog;
  readonly #running = new Map<string, Promise<RequestOutcome>>();

  constructor(ledger: RequestLedger, log: LinkLog) {
    this.#ledger = ledger;
    this.#log = log;
  }

  execute(
    deviceId: string,
    request: PhoneRequest,
    run: () => Promise<unknown>,
  ): Promise<RequestOutcome> {
    if (repeatableTypes.has(request.type)) return this.#run(deviceId, request, run);
    const key = `${deviceId}:${request.id}`;
    const existing = this.#running.get(key);
    if (existing) return existing;
    const outcome = this.#runOnce(key, deviceId, request, run);
    this.#running.set(key, outcome);
    return outcome;
  }

  async #runOnce(
    key: string,
    deviceId: string,
    request: PhoneRequest,
    run: () => Promise<unknown>,
  ): Promise<RequestOutcome> {
    try {
      const entry = await this.#ledger.begin(key);
      if (entry.state === 'finished') {
        this.#running.delete(key);
        return entry.outcome;
      }
      if (entry.state === 'unfinished') {
        this.#running.delete(key);
        return failure(
          'RUN_FAILED',
          tr(
            'PC 앱이 꺼져 처리 결과를 확인하지 못했습니다.',
            'The PC app was closed, so the result is unknown.',
          ),
        );
      }
    } catch (error) {
      // 기록하지 못하면 두 번 실행될 수 있으므로 실행하지 않습니다.
      this.#running.delete(key);
      return this.#internalFailure(deviceId, request, error);
    }
    const outcome = await this.#run(deviceId, request, run);
    try {
      await this.#ledger.finish(key, outcome);
      this.#running.delete(key);
    } catch (error) {
      // 결과를 저장하지 못했으므로 앱이 켜져 있는 동안은 메모리의 결과로 중복을 막습니다.
      this.#internalFailure(deviceId, request, error);
    }
    return outcome;
  }

  async #run(
    deviceId: string,
    request: PhoneRequest,
    run: () => Promise<unknown>,
  ): Promise<RequestOutcome> {
    const outcome = await this.read(deviceId, request, run);
    return outcome.ok ? { ok: true, result: outcome.value } : outcome;
  }

  /** 기록하지 않고 실행합니다. 여러 번 실행해도 되는 요청에만 씁니다. */
  async read<T>(
    deviceId: string,
    request: Pick<PhoneRequest, 'id' | 'type'>,
    run: () => Promise<T>,
  ): Promise<{ ok: true; value: T } | Extract<RequestOutcome, { ok: false }>> {
    try {
      return { ok: true, value: await run() };
    } catch (error) {
      if (error instanceof AppErrorException) return { ok: false, error: error.appError };
      return this.#internalFailure(deviceId, request, error);
    }
  }

  /** 예상하지 못한 오류의 문구에는 요청 내용이 들어 있을 수 있어 진단 ID와 종류만 남깁니다. */
  #internalFailure(
    deviceId: string,
    { id, type }: Pick<PhoneRequest, 'id' | 'type'>,
    error: unknown,
  ): Extract<RequestOutcome, { ok: false }> {
    const diagnosticId = createId().slice(0, 8);
    this.#log({
      event: 'request.failed',
      deviceId,
      requestId: id,
      requestType: type,
      diagnosticId,
      reason: error instanceof Error ? error.name : typeof error,
    });
    return failure(
      'INTERNAL',
      tr(
        `PC에서 문제가 생겼습니다. 진단 ID: ${diagnosticId}`,
        `Something went wrong on your PC. Diagnostic ID: ${diagnosticId}`,
      ),
    );
  }
}

export function failure(
  ...args: Parameters<typeof createAppError>
): Extract<RequestOutcome, { ok: false }> {
  return { ok: false, error: createAppError(...args) };
}
