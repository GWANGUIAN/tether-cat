import { z } from 'zod';

const KEY = 'notifications';
const PCS_KEY = 'notification-pcs';
const HOUR = 60;

/** 폰 전체에 하나입니다. */
const preferencesSchema = z.object({
  isEnabled: z.boolean(),
  attention: z.boolean(),
  done: z.boolean(),
  failed: z.boolean(),
  /** 자정부터 센 분입니다. 꺼도 고른 시각은 남겨 둡니다. */
  quietHours: z.object({ isEnabled: z.boolean(), start: z.number(), end: z.number() }),
  /** 첫 일을 보낸 뒤 알림을 받을지 물어봤습니다. */
  wasAsked: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof preferencesSchema>;

const pcSchema = z.object({
  mutedRoomIds: z.array(z.string()),
  /** 중계 서버에 이 폰의 푸시 주소를 등록했습니다. */
  wasRegistered: z.boolean(),
});
/** PC마다 다른 값입니다. */
export type PcPreferences = z.infer<typeof pcSchema>;
const pcsSchema = z.record(z.string(), pcSchema);

const defaults: NotificationPreferences = {
  isEnabled: false,
  attention: true,
  done: true,
  failed: true,
  quietHours: { isEnabled: false, start: 23 * HOUR, end: 7 * HOUR },
  wasAsked: false,
};
const pcDefaults: PcPreferences = { mutedRoomIds: [], wasRegistered: false };

/** 저장한 적이 없거나 형식이 바뀌었으면 `undefined`입니다. */
function read<T>(key: string, schema: z.ZodType<T>): T | undefined {
  try {
    return schema.safeParse(JSON.parse(localStorage.getItem(key) ?? '')).data;
  } catch {
    // JSON이 아닙니다.
    return undefined;
  }
}

export const readPreferences = (): NotificationPreferences =>
  read(KEY, preferencesSchema) ?? defaults;

export function savePreferences(preferences: NotificationPreferences): void {
  localStorage.setItem(KEY, JSON.stringify(preferences));
}

export const readPcs = (): Record<string, PcPreferences> => read(PCS_KEY, pcsSchema) ?? {};

export const readPc = (pcId: string): PcPreferences => readPcs()[pcId] ?? pcDefaults;

export function savePc(pcId: string, preferences: PcPreferences): void {
  localStorage.setItem(PCS_KEY, JSON.stringify({ ...readPcs(), [pcId]: preferences }));
}

export function deletePc(pcId: string): void {
  const { [pcId]: _, ...others } = readPcs();
  localStorage.setItem(PCS_KEY, JSON.stringify(others));
}

/** PC를 한 대만 연결하던 버전은 PC마다 다른 값도 한곳에 두었습니다. 그 PC의 것으로 옮깁니다. */
export function adoptOldPreferences(pcId: string): void {
  if (localStorage.getItem(PCS_KEY) !== null) return;
  const old = read(KEY, pcSchema);
  if (old) savePc(pcId, old);
}

/** 마지막 PC의 연결을 지우면 다음 PC에서는 처음부터 다시 정합니다. */
export function clearPreferences(): void {
  localStorage.removeItem(KEY);
  localStorage.removeItem(PCS_KEY);
}
