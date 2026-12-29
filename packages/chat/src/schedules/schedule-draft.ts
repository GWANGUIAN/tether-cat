import {
  type ConnectorSummary,
  localDateAndMinute,
  type ScheduleInput,
  type ScheduleSummary,
  type ScheduleTiming,
} from '@tethercat/protocol';
import { createId } from '@tethercat/client';

export type Repeat = ScheduleTiming['kind'];

/** 쓰는 중인 예약입니다. 반복을 바꿔도 고른 요일과 날짜가 남도록 모두 따로 둡니다. */
export interface ScheduleDraft extends Omit<ScheduleInput, 'timing' | 'workspaceId'> {
  workspaceId: string | undefined;
  repeat: Repeat;
  /** `08:00` 같은 24시간 시각입니다. */
  time: string;
  date: string;
  /** 0은 일요일입니다. */
  days: number[];
  dayOfMonth: number;
}

const HOUR_MS = 60 * 60_000;

export function newDraft(now: number, timeZone: string): ScheduleDraft {
  const { date } = localDateAndMinute(now + 24 * HOUR_MS, timeZone);
  return {
    id: createId(),
    name: '',
    prompt: '',
    repeat: 'daily',
    time: '08:00',
    date,
    days: [1],
    dayOfMonth: 1,
    timeZone,
    workspaceId: undefined,
    connectorIds: [],
    permissionMode: 'ask',
    missed: 'skip',
  };
}

export function toDraft(schedule: ScheduleSummary, now: number): ScheduleDraft {
  const { id, name, prompt, timing, timeZone, workspaceId } = schedule;
  const { connectorIds, permissionMode, missed } = schedule;
  return {
    ...newDraft(now, timeZone),
    id,
    name,
    prompt,
    workspaceId,
    connectorIds,
    permissionMode,
    missed,
    repeat: timing.kind,
    time: toClock(timing.time),
    ...(timing.kind === 'once' && { date: timing.date }),
    ...(timing.kind === 'weekly' && { days: timing.days }),
    ...(timing.kind === 'monthly' && { dayOfMonth: timing.day }),
  };
}

/** 시각이나 요일을 고르지 않았으면 `undefined`입니다. */
export function toTiming({
  repeat,
  time: clock,
  date,
  days,
  dayOfMonth,
}: ScheduleDraft): ScheduleTiming | undefined {
  const [hour, minute] = clock.split(':').map(Number);
  if (hour === undefined || minute === undefined || Number.isNaN(hour + minute)) return undefined;
  const time = hour * 60 + minute;
  switch (repeat) {
    case 'once':
      return date === '' ? undefined : { kind: repeat, date, time };
    case 'weekly':
      return days.length === 0 ? undefined : { kind: repeat, days, time };
    case 'monthly':
      return { kind: repeat, day: dayOfMonth, time };
    case 'daily':
    case 'weekdays':
      return { kind: repeat, time };
  }
}

/** PC에서 없어진 연동은 뺍니다. */
export function toInput(
  draft: ScheduleDraft,
  timing: ScheduleTiming,
  connectors: readonly ConnectorSummary[],
): ScheduleInput {
  const { id, name, prompt, timeZone, workspaceId, connectorIds, permissionMode, missed } = draft;
  return {
    id,
    name: name.trim(),
    prompt: prompt.trim(),
    timing,
    timeZone,
    connectorIds: connectorIds.filter((used) => connectors.some((known) => known.id === used)),
    permissionMode,
    missed,
    ...(workspaceId !== undefined && { workspaceId }),
  };
}

const toClock = (minute: number): string =>
  [Math.floor(minute / 60), minute % 60].map((part) => String(part).padStart(2, '0')).join(':');
