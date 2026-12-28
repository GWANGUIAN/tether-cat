/** 시간을 다루는 코드를 가짜 시계로 시험할 수 있게 합니다. */
export interface Clock {
  now(): number;
  /** `delayMs` 뒤에 한 번 실행합니다. 돌려받은 함수로 취소합니다. */
  schedule(delayMs: number, run: () => void): () => void;
}

// Node, 브라우저, Workers에 모두 있는 함수만 선언해 특정 플랫폼의 타입에 기대지 않습니다.
declare function setTimeout(run: () => void, delayMs: number): unknown;
declare function clearTimeout(timer: unknown): void;

export const systemClock: Clock = {
  now: () => Date.now(),
  schedule: (delayMs, run) => {
    const timer = setTimeout(run, delayMs);
    return () => clearTimeout(timer);
  },
};
