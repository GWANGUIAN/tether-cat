import { z } from 'zod';
import { uuidSchema } from './ids.js';

/** 하루 중의 시각입니다. 자정부터 센 분입니다. */
const minuteOfDaySchema = z.int().min(0).max(1439);

/** `Asia/Seoul` 같은 이름입니다. 모르는 이름이면 방해 금지 시간을 계산할 수 없습니다. */
const timeZoneSchema = z.string().max(64).refine(isTimeZone);

/** 폰마다 정하는 알림 설정입니다. PC는 이 설정에 맞는 알림만 중계 서버에 요청합니다. */
export const notificationSettingsSchema = z.object({
  /** 승인, 질문, 로그인처럼 답이 필요한 요청 */
  attention: z.boolean(),
  done: z.boolean(),
  failed: z.boolean(),
  /** `end`가 `start`보다 이르면 다음 날까지입니다. */
  quietHours: z
    .object({ start: minuteOfDaySchema, end: minuteOfDaySchema, timeZone: timeZoneSchema })
    .optional(),
  mutedRoomIds: z.array(uuidSchema).max(1000),
});
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;

function isTimeZone(value: string): boolean {
  try {
    return Intl.DateTimeFormat('en', { timeZone: value }) !== undefined;
  } catch {
    // 모르는 이름이면 `RangeError`가 납니다.
    return false;
  }
}
