import { z } from 'zod';
import { uuidSchema } from './ids.js';
import { minuteOfDaySchema, timeZoneSchema } from './time-zone.js';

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
