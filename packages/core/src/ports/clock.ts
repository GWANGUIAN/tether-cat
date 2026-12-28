/** 시간을 다루는 규칙을 가짜 시계로 시험할 수 있게 합니다. */
export interface Clock {
  now(): number;
  /** `delayMs` 뒤에 한 번 실행합니다. 돌려받은 함수로 취소합니다. */
  schedule(delayMs: number, run: () => void): () => void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  schedule: (delayMs, run) => {
    const timer = setTimeout(run, delayMs);
    return () => clearTimeout(timer);
  },
};
