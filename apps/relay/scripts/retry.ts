// R2 요청이 Cloudflare나 네트워크의 일시적인 문제로 실패했을 때만 다시 시도합니다.

export interface Attempt {
  ok: boolean;
  text: string;
}

/** 다시 시도하기 전에 기다리는 시간입니다. 이만큼 시도하고도 실패하면 포기합니다. */
export const RETRY_DELAYS_MS = [5_000, 15_000, 45_000];

/**
 * wrangler는 실패한 응답을 `Failed to fetch <경로> - <상태 코드>: ...`로 알립니다.
 * 권한이 없거나 파일이 없는 것처럼 다시 해도 같은 실패는 넣지 않습니다.
 */
const TRANSIENT_FAILURE =
  /Failed to fetch \S+ - (?:408|429|5\d\d):|fetch failed|\b(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|EAI_AGAIN|UND_ERR_\w+)\b/;

/** 같은 요청을 반복해도 결과가 같은 일에만 씁니다. 마지막 결과를 돌려줍니다. */
export function retryTransient(run: () => Attempt, wait: (ms: number) => void): Attempt {
  for (const delay of RETRY_DELAYS_MS) {
    const attempt = run();
    if (attempt.ok || !TRANSIENT_FAILURE.test(attempt.text)) return attempt;
    wait(delay);
  }
  return run();
}
