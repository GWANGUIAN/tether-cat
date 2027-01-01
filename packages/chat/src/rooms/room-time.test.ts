import { expect, it } from 'vitest';
import { formatRoomTime } from './room-time.js';

const at = (...parts: [number, number, number, number?, number?]) => new Date(...parts);
const show = (date: Date, now: Date) => formatRoomTime(date.getTime(), now);

it('오늘은 시각, 어제는 "어제", 그 전은 날짜로 보여 줍니다', () => {
  const now = at(2026, 5, 10, 0, 30);
  expect(show(at(2026, 5, 10, 0, 5), now)).toBe('오전 12:05');
  // 한 시간도 지나지 않았지만 날짜가 바뀌었습니다.
  expect(show(at(2026, 5, 9, 23, 50), now)).toBe('어제');
  expect(show(at(2026, 5, 9), now)).toBe('어제');
  expect(show(at(2026, 5, 8, 23, 59), now)).toBe('6월 8일');
});

it('해가 다르면 연도를 적고, 1월 1일에도 어제를 알아봅니다', () => {
  const now = at(2027, 0, 1, 9);
  expect(show(at(2026, 11, 31, 20), now)).toBe('어제');
  expect(show(at(2026, 11, 24, 20), now)).toBe('2026년 12월 24일');
});
