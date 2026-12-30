import { describe, expect, test } from 'vitest';
import { RETRY_DELAYS_MS, retryTransient, type Attempt } from '../scripts/retry.ts';

const path = '/accounts/a/r2/buckets/b/objects/releases/1.3.0/TetherCat-1.3.0-arm64.dmg';
const failed = (text: string): Attempt => ({ ok: false, text });
const done: Attempt = { ok: true, text: '' };

/** 준비한 결과를 차례로 돌려주고, 실행한 횟수와 기다린 시간을 셉니다. */
function play(results: Attempt[]) {
  const waits: number[] = [];
  let runs = 0;
  const result = retryTransient(
    () => results[runs++] ?? failed('준비한 결과가 없습니다.'),
    (ms) => waits.push(ms),
  );
  return { result, runs, waits };
}

describe('R2 요청 재시도', () => {
  test.each([
    `Failed to fetch ${path} - 520: <none>;`,
    `Failed to fetch ${path} - 429: Too Many Requests;`,
    'TypeError: fetch failed',
    'read ECONNRESET',
  ])('일시적인 실패는 다시 시도합니다: %s', (text) => {
    expect(play([failed(text), done])).toEqual({ result: done, runs: 2, waits: [5_000] });
  });

  test.each([
    `Failed to fetch ${path} - 403: Forbidden;`,
    'The specified key does not exist.',
    'Authentication error [code: 10000]',
  ])('다시 해도 같은 실패는 바로 돌려줍니다: %s', (text) => {
    expect(play([failed(text), done])).toEqual({ result: failed(text), runs: 1, waits: [] });
  });

  test('계속 실패하면 마지막 실패를 돌려줍니다', () => {
    const outage = failed(`Failed to fetch ${path} - 503: <none>;`);
    const { result, runs, waits } = play(Array.from({ length: 10 }, () => outage));
    expect(result).toBe(outage);
    expect(runs).toBe(RETRY_DELAYS_MS.length + 1);
    expect(waits).toEqual(RETRY_DELAYS_MS);
  });
});
