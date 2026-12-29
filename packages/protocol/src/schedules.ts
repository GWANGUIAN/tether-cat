import { z } from 'zod';
import { timestampSchema, uuidSchema } from './ids.js';
import { connectorIdsSchema, permissionModeSchema } from './room-options.js';
import { minuteOfDaySchema, timeZoneSchema } from './time-zone.js';

export const MAX_SCHEDULES = 30;
export const MAX_SCHEDULE_NAME = 60;
/** 저장해 두는 지시의 길이입니다. 상태를 보낼 때마다 함께 보내므로 제한합니다. */
export const MAX_PROMPT_LENGTH = 4_000;

/** `2027-01-31` 같은 날짜입니다. 시간대는 따로 정합니다. */
export const dateSchema = z.iso.date();

/** 0은 일요일입니다. */
export const weekdaySchema = z.int().min(0).max(6);

/** 언제 실행할지입니다. 시각은 예약의 시간대를 따릅니다. 가장 잦아도 하루에 한 번입니다. */
export const scheduleTimingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('once'), date: dateSchema, time: minuteOfDaySchema }),
  z.object({ kind: z.literal('daily'), time: minuteOfDaySchema }),
  z.object({ kind: z.literal('weekdays'), time: minuteOfDaySchema }),
  z.object({
    kind: z.literal('weekly'),
    days: z.array(weekdaySchema).min(1).max(7),
    time: minuteOfDaySchema,
  }),
  /** 그날이 없는 달에는 마지막 날에 실행합니다. */
  z.object({
    kind: z.literal('monthly'),
    day: z.int().min(1).max(31),
    time: minuteOfDaySchema,
  }),
]);
export type ScheduleTiming = z.infer<typeof scheduleTimingSchema>;

/** PC가 꺼져 있어 제때 실행하지 못했을 때 할 일입니다. */
export const missedPolicySchema = z.enum(['skip', 'run_late']);
export type MissedPolicy = z.infer<typeof missedPolicySchema>;

/** 사용자가 정하는 내용입니다. */
export const scheduleInputSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1).max(MAX_SCHEDULE_NAME),
  prompt: z.string().trim().min(1).max(MAX_PROMPT_LENGTH),
  timing: scheduleTimingSchema,
  timeZone: timeZoneSchema,
  workspaceId: uuidSchema.optional(),
  connectorIds: connectorIdsSchema,
  permissionMode: permissionModeSchema,
  missed: missedPolicySchema,
});
export type ScheduleInput = z.infer<typeof scheduleInputSchema>;

export const scheduleRunSchema = z.object({
  id: uuidSchema,
  /** 실행하기로 한 시각입니다. 직접 실행했으면 누른 시각입니다. */
  dueAt: timestampSchema,
  /** `running`은 순서를 기다리는 것도 포함합니다. */
  status: z.enum(['running', 'done', 'failed', 'interrupted', 'skipped']),
  /** 사용자가 직접 실행했습니다. */
  manual: z.boolean(),
  /** 실패했거나 건너뛴 이유입니다. */
  message: z.string().optional(),
  /** 결과가 있는 방입니다. 이미 지워졌을 수 있습니다. */
  roomId: uuidSchema.optional(),
});
export type ScheduleRun = z.infer<typeof scheduleRunSchema>;

export const scheduleSummarySchema = scheduleInputSchema.extend({
  enabled: z.boolean(),
  /** 꺼 두었거나 한 번 실행하는 예약이 끝났으면 없습니다. */
  nextRunAt: timestampSchema.optional(),
  /** 연달아 실패해 저절로 꺼졌습니다. */
  stopped: z.boolean(),
  roomId: uuidSchema.optional(),
  lastRun: scheduleRunSchema.optional(),
});
export type ScheduleSummary = z.infer<typeof scheduleSummarySchema>;

/** `schedule.history`의 결과입니다. 최근 것부터 담습니다. */
export const scheduleHistorySchema = z.object({ runs: z.array(scheduleRunSchema) });
