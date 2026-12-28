declare function setTimeout(run: (value: unknown) => void, ms: number): void;
import { expect, it } from 'vitest';

it('일부러 실패', async () => {
  await new Promise((resolve) => setTimeout(resolve, 45_000));
  expect(1).toBe(2);
}, 60_000);
