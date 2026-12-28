export interface BucketOptions {
  /** 한꺼번에 보낼 수 있는 최대 개수 */
  burst: number;
  perSecond: number;
}

/**
 * 연결 하나의 속도 제한입니다. 메모리에만 두므로 Durable Object가 잠들면 처음으로 돌아가지만,
 * 잠들 만큼 쉬었다면 어차피 다시 채워집니다.
 */
export class TokenBucket {
  readonly #options: BucketOptions;
  #tokens: number;
  #updatedAt: number;

  constructor(options: BucketOptions, now: number) {
    this.#options = options;
    this.#tokens = options.burst;
    this.#updatedAt = now;
  }

  take(now: number): boolean {
    const { burst, perSecond } = this.#options;
    const refill = ((now - this.#updatedAt) / 1000) * perSecond;
    this.#tokens = Math.min(burst, this.#tokens + refill);
    this.#updatedAt = now;
    if (this.#tokens < 1) return false;
    this.#tokens -= 1;
    return true;
  }
}
