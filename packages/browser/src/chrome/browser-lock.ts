import type { Clock } from '@tethercat/core';
import { browserError } from '../browser-error.js';

export const LOCK_WAIT_MS = 2 * 60_000;

/** 두 작업이 같은 로그인과 화면을 동시에 건드리지 않게, 한 번에 한 작업만 브라우저를 씁니다. */
export class BrowserLock {
  readonly #clock: Clock;
  #isHeld = false;
  readonly #waiting: (() => void)[] = [];

  constructor(clock: Clock) {
    this.#clock = clock;
  }

  /** 다 쓰면 돌려받은 함수를 한 번 부릅니다. */
  async acquire(signal: AbortSignal): Promise<() => void> {
    signal.throwIfAborted();
    if (this.#isHeld) await this.#wait(signal);
    this.#isHeld = true;
    let isReleased = false;
    return () => {
      if (isReleased) return;
      isReleased = true;
      const next = this.#waiting.shift();
      // 자리를 비우지 않고 넘겨 그사이에 끼어들지 못하게 합니다.
      if (next) next();
      else this.#isHeld = false;
    };
  }

  #wait(signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const finish = (settle: () => void) => {
        cancel();
        signal.removeEventListener('abort', onAbort);
        const index = this.#waiting.indexOf(onTurn);
        if (index !== -1) this.#waiting.splice(index, 1);
        settle();
      };
      const onTurn = () => finish(resolve);
      const onAbort = () => finish(() => reject(browserError('작업이 중단되었습니다.')));
      const cancel = this.#clock.schedule(LOCK_WAIT_MS, () =>
        finish(() =>
          reject(
            browserError(
              '다른 작업이 브라우저를 쓰고 있습니다. 그 작업이 끝난 뒤 다시 시도하세요.',
            ),
          ),
        ),
      );
      signal.addEventListener('abort', onAbort, { once: true });
      this.#waiting.push(onTurn);
    });
  }
}
