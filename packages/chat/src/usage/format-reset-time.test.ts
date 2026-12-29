import { expect, it } from 'vitest';
import { formatResetTime } from './format-reset-time.js';

it('오늘이면 시각만, 아니면 날짜와 요일도 알려 줍니다', () => {
  const now = new Date(2026, 0, 2, 9);
  expect(formatResetTime(new Date(2026, 0, 2, 15, 0).getTime(), now)).toBe(
    '오후 3:00에 초기화돼요',
  );
  expect(formatResetTime(new Date(2026, 0, 5, 15, 0).getTime(), now)).toBe(
    '1월 5일 (월) 오후 3:00에 초기화돼요',
  );
});
