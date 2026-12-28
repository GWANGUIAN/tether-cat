import { mkdtempSync, realpathSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { createClaudeUsageReader, toUsageLimits } from './claude-usage.js';
import { startFakeClaude } from './testing/fake-claude.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-usage-')));
// 동기로 지우면 기다리는 동안 SDK가 실행 파일을 끄지 못해, Windows에서는 폴더가 계속 잠겨 있습니다.
afterAll(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }), 30_000);

it('아는 한도만 뽑고, 형식이 바뀐 것은 그것만 뺍니다', () => {
  const five_hour = { utilization: 41.6, resets_at: '2026-01-02T03:00:00.123+00:00' };
  const resetsAt = Date.parse(five_hour.resets_at);
  expect(
    toUsageLimits({
      rate_limits: { five_hour, seven_day: { utilization: 130, resets_at: null }, other: 1 },
    }),
  ).toEqual([
    { kind: 'five_hour', percent: 42, resetsAt },
    { kind: 'seven_day', percent: 100 },
  ]);
  expect(toUsageLimits({ rate_limits: { five_hour, seven_day: { utilization: '많음' } } })).toEqual(
    [{ kind: 'five_hour', percent: 42, resetsAt }],
  );
  const unknowns = [undefined, null, {}, { rate_limits: null }, { rate_limits: 'x' }];
  for (const unknown of unknowns) expect(toUsageLimits(unknown)).toEqual([]);
});

it('구독이 아니면 비어 있고, 실행하지 못해도 던지지 않으며, 메시지를 보내지 않습니다', async () => {
  const claude = await startFakeClaude(root, []);
  const errors: unknown[] = [];
  const reader = (executable: string) =>
    createClaudeUsageReader({ executable, configDir: join(root, 'claude') }, root, (error) =>
      errors.push(error),
    );
  expect(await reader(claude.executable)()).toEqual([]);
  expect(errors).toEqual([]);
  expect(claude.requests).toEqual([]);
  expect(await reader(join(root, 'missing.exe'))()).toEqual([]);
  expect(errors).toHaveLength(1);
  claude.close();
}, 60_000);
