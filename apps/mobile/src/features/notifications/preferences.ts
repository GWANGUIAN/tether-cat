import { z } from 'zod';

const KEY = 'notifications';
const HOUR = 60;

const preferencesSchema = z.object({
  isEnabled: z.boolean(),
  attention: z.boolean(),
  done: z.boolean(),
  failed: z.boolean(),
  /** 자정부터 센 분입니다. 꺼도 고른 시각은 남겨 둡니다. */
  quietHours: z.object({ isEnabled: z.boolean(), start: z.number(), end: z.number() }),
  mutedRoomIds: z.array(z.string()),
  /** 첫 일을 보낸 뒤 알림을 받을지 물어봤습니다. */
  wasAsked: z.boolean(),
  /** 중계 서버에 이 폰의 푸시 주소를 등록했습니다. */
  wasRegistered: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof preferencesSchema>;

const defaults: NotificationPreferences = {
  isEnabled: false,
  attention: true,
  done: true,
  failed: true,
  quietHours: { isEnabled: false, start: 23 * HOUR, end: 7 * HOUR },
  mutedRoomIds: [],
  wasAsked: false,
  wasRegistered: false,
};

export function readPreferences(): NotificationPreferences {
  try {
    return preferencesSchema.parse(JSON.parse(localStorage.getItem(KEY) ?? ''));
  } catch {
    // 저장한 적이 없거나 형식이 바뀌었습니다.
    return defaults;
  }
}

export function savePreferences(preferences: NotificationPreferences): void {
  localStorage.setItem(KEY, JSON.stringify(preferences));
}

/** 연결을 지우면 다음 PC에서는 처음부터 다시 정합니다. */
export function clearPreferences(): void {
  localStorage.removeItem(KEY);
}
