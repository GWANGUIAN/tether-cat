import { randomUUID } from 'node:crypto';
import type { Clock } from '../ports/clock.js';

export const APPROVAL_TIMEOUT_MS = 10 * 60_000;
/** 로그인 화면은 오래 두면 만료되므로 승인만큼만 기다립니다. */
export const SECRET_TIMEOUT_MS = 10 * 60_000;
/** 질문은 위험한 일을 붙잡고 있지 않으므로 더 오래 기다립니다. */
export const QUESTION_TIMEOUT_MS = 30 * 60_000;

/** 사용자가 답하지 않고 끝난 결과입니다. */
export interface Unanswered {
  outcome: 'cancelled' | 'expired';
}

interface Waiting<T> {
  cancelTimer: () => void;
  resolve: (result: T | Unanswered) => void;
}

/** 한 실행에서 사용자의 답을 기다리는 한 종류의 요청입니다. 어떤 경우에도 한 번만 끝납니다. */
export class PendingRequests<T> {
  readonly #clock: Clock;
  readonly #timeoutMs: number;
  /** 결과를 저장했으면 `true`입니다. */
  readonly #onSettled: (requestId: string, result: T | Unanswered) => boolean;
  readonly #waiting = new Map<string, Waiting<T>>();

  constructor(
    clock: Clock,
    timeoutMs: number,
    onSettled: (requestId: string, result: T | Unanswered) => boolean,
  ) {
    this.#clock = clock;
    this.#timeoutMs = timeoutMs;
    this.#onSettled = onSettled;
  }

  get size(): number {
    return this.#waiting.size;
  }

  open(): { requestId: string; expiresAt: number; result: Promise<T | Unanswered> } {
    const requestId = randomUUID();
    const { promise, resolve } = Promise.withResolvers<T | Unanswered>();
    const cancelTimer = this.#clock.schedule(this.#timeoutMs, () =>
      this.settle(requestId, { outcome: 'expired' }),
    );
    this.#waiting.set(requestId, { cancelTimer, resolve });
    return { requestId, expiresAt: this.#clock.now() + this.#timeoutMs, result: promise };
  }

  /** 기다리는 요청이 아니면 `false`입니다. */
  settle(requestId: string, result: T | Unanswered): boolean {
    const waiting = this.#waiting.get(requestId);
    if (!waiting) return false;
    this.#waiting.delete(requestId);
    waiting.cancelTimer();
    // 결과를 저장한 뒤에 작업을 이어 갑니다. 저장하지 못하면 답이 없던 것으로 합니다.
    waiting.resolve(this.#onSettled(requestId, result) ? result : { outcome: 'cancelled' });
    return true;
  }

  cancelAll(): void {
    for (const requestId of this.#waiting.keys()) this.settle(requestId, { outcome: 'cancelled' });
  }
}
