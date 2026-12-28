import { randomUUID } from 'node:crypto';
import type { RequestOutcome } from '@tethercat/protocol';
import type { ApprovalOutcome } from '../ports/agent-runner.js';
import type { Clock } from '../ports/clock.js';

export const APPROVAL_TIMEOUT_MS = 10 * 60_000;

/** 한 실행에서 응답을 기다리는 승인입니다. 어떤 경우에도 한 번만 끝납니다. */
export class PendingApprovals {
  readonly #clock: Clock;
  /** 결과를 저장했으면 `true`입니다. */
  readonly #onSettled: (requestId: string, outcome: RequestOutcome) => boolean;
  readonly #waiting = new Map<string, (outcome: ApprovalOutcome) => void>();

  constructor(clock: Clock, onSettled: (requestId: string, outcome: RequestOutcome) => boolean) {
    this.#clock = clock;
    this.#onSettled = onSettled;
  }

  get size(): number {
    return this.#waiting.size;
  }

  open(): { requestId: string; expiresAt: number; outcome: Promise<ApprovalOutcome> } {
    const requestId = randomUUID();
    const { promise, resolve } = Promise.withResolvers<ApprovalOutcome>();
    const cancelTimer = this.#clock.schedule(APPROVAL_TIMEOUT_MS, () =>
      this.settle(requestId, 'expired'),
    );
    this.#waiting.set(requestId, (outcome) => {
      cancelTimer();
      resolve(outcome);
    });
    return { requestId, expiresAt: this.#clock.now() + APPROVAL_TIMEOUT_MS, outcome: promise };
  }

  /** 기다리는 요청이 아니면 `false`입니다. */
  settle(requestId: string, outcome: ApprovalOutcome): boolean {
    const resolve = this.#waiting.get(requestId);
    if (!resolve) return false;
    this.#waiting.delete(requestId);
    // 결과를 저장한 뒤에 도구를 실행합니다. 저장하지 못하면 실행하지 않습니다.
    resolve(this.#onSettled(requestId, outcome) ? outcome : 'cancelled');
    return true;
  }

  cancelAll(): void {
    for (const requestId of this.#waiting.keys()) this.settle(requestId, 'cancelled');
  }
}
