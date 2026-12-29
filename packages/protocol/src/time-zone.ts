import { z } from 'zod';

/** `Asia/Seoul` 같은 이름입니다. 모르는 이름이면 시각을 계산할 수 없습니다. */
export const timeZoneSchema = z.string().max(64).refine(isTimeZone);

/** 하루 중의 시각입니다. 자정부터 센 분입니다. */
export const minuteOfDaySchema = z.int().min(0).max(1439);

function isTimeZone(value: string): boolean {
  try {
    return Intl.DateTimeFormat('en', { timeZone: value }) !== undefined;
  } catch {
    // 모르는 이름이면 `RangeError`가 납니다.
    return false;
  }
}
