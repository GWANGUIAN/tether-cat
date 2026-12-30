import type { PushSupport, PushTarget } from '@tethercat/protocol/relay';
import type { PhoneNotifications } from '../../platform/index.js';

/** 모든 PC가 함께 쓰는 이 폰의 푸시 주소입니다. 한 PC가 받는 동안 다른 PC가 버리지 않게 차례로 합니다. */
export class SharedPushTarget {
  readonly #platform: PhoneNotifications;
  #last: Promise<unknown> = Promise.resolve();

  constructor(platform: PhoneNotifications) {
    this.#platform = platform;
  }

  /**
   * `claim`은 주소를 받은 직후에 부릅니다. 여기서 쓰고 있다고 적어 두어야 `releaseUnless`가 버리지
   * 않습니다.
   */
  take(
    support: PushSupport,
    isInUse: () => boolean,
    claim: () => void,
  ): Promise<PushTarget | 'conflict' | undefined> {
    return this.#enqueue(async () => {
      const target = await this.#platform.getTarget(support, isInUse());
      if (target !== undefined && target !== 'conflict') claim();
      return target;
    });
  }

  /** 쓰는 PC가 없으면 버립니다. */
  releaseUnless(isInUse: () => boolean): Promise<void> {
    return this.#enqueue(async () => {
      if (!isInUse()) await this.#platform.clearTarget();
    });
  }

  #enqueue<T>(run: () => Promise<T>): Promise<T> {
    const result = this.#last.then(run, run);
    this.#last = result.catch(() => {});
    return result;
  }
}
