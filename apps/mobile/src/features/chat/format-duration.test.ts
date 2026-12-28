import { expect, it } from 'vitest';
import { formatDuration } from './format-duration.js';

it.each([
  [900, '0초'],
  [59_999, '59초'],
  [72_000, '1분 12초'],
  [3_720_000, '1시간 2분'],
])('%i → %s', (ms, text) => {
  expect(formatDuration(ms)).toBe(text);
});
