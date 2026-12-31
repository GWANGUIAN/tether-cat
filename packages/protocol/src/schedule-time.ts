import type { ScheduleTiming } from './schedules.js';
import { t } from './messages/index.js';

const DAY_MS = 24 * 60 * 60_000;
/** 1년에 한 번뿐인 날짜는 없으므로 한 달 남짓이면 다음 실행을 찾습니다. */
const SEARCH_DAYS = 63;
/** 예상 실행 횟수를 세는 기간입니다. */
export const FORECAST_DAYS = 30;

/** 시간대의 달력에서 본 날짜입니다. 시각이 없으므로 UTC 자정의 값으로 다룹니다. */
type LocalDate = number;

/**
 * `after`보다 뒤인 첫 실행 시각입니다. 더 없으면 `undefined`입니다. 서머타임으로 없어진 시각이면 바로
 * 뒤로 미루고, 두 번 있는 시각이면 먼저 오는 쪽에만 실행합니다.
 */
export function nextOccurrence(
  timing: ScheduleTiming,
  timeZone: string,
  after: number,
): number | undefined {
  if (timing.kind === 'once') {
    const at = toEpoch(Date.parse(timing.date), timing.time, timeZone);
    return at > after ? at : undefined;
  }
  // 바로 앞날의 시각이 서머타임으로 밀렸을 수 있어 하루 전부터 봅니다.
  const start = localDateOf(after, timeZone) - DAY_MS;
  for (let offset = 0; offset <= SEARCH_DAYS; offset++) {
    const date = start + offset * DAY_MS;
    if (!runsOn(timing, date)) continue;
    const at = toEpoch(date, timing.time, timeZone);
    if (at > after) return at;
  }
  return undefined;
}

/** `after`부터 `until`까지의 실행 시각입니다. `until`은 넣습니다. */
export function occurrencesBetween(
  timing: ScheduleTiming,
  timeZone: string,
  after: number,
  until: number,
): number[] {
  const found: number[] = [];
  for (let at = nextOccurrence(timing, timeZone, after); at !== undefined && at <= until;) {
    found.push(at);
    at = nextOccurrence(timing, timeZone, at);
  }
  return found;
}

/** 앞으로 30일 동안 실행할 횟수입니다. */
export const countRuns = (timing: ScheduleTiming, timeZone: string, from: number): number =>
  occurrencesBetween(timing, timeZone, from, from + FORECAST_DAYS * DAY_MS).length;

const weekdayNames = [
  t('schedule-time.sun'),
  t('schedule-time.mon'),
  t('schedule-time.tue'),
  t('schedule-time.wed'),
  t('schedule-time.thu'),
  t('schedule-time.fri'),
  t('schedule-time.sat'),
] as const;

/** 한국어는 월과 일을 따로 쓰고, 영어는 `Jan 5`처럼 만든 `monthAndDay`를 씁니다. */
const datePartsOf = (date: Date) => ({
  year: date.getUTCFullYear(),
  month: date.getUTCMonth() + 1,
  day: date.getUTCDate(),
  weekday: weekdayNames[date.getUTCDay()] ?? '',
  monthAndDay: date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }),
});

/** 예: "매주 월·수 오전 8:00" */
export function describeTiming(timing: ScheduleTiming): string {
  const time = describeMinute(timing.time);
  switch (timing.kind) {
    case 'once': {
      const { year, month, day, monthAndDay } = datePartsOf(new Date(Date.parse(timing.date)));
      return t('schedule-time.once', { monthAndDay, year, time, month, day });
    }
    case 'daily':
      return t('schedule-time.daily-at-time', { time });
    case 'weekdays':
      return t('schedule-time.weekdays-at-time', { time });
    case 'weekly': {
      const days = [...new Set(timing.days)].toSorted((a, b) => mondayFirst(a) - mondayFirst(b));
      const names = days.map((day) => weekdayNames[day]).join(t('schedule-time.day-separator'));
      return t('schedule-time.every-names-at-time', { names, time });
    }
    case 'monthly':
      return timing.day > 28
        ? t('schedule-time.monthly-on-late-day', { day: timing.day, time })
        : t('schedule-time.monthly-on-day-at-time', { day: timing.day, time });
  }
}

/** 예: "오전 8:00" */
export function describeMinute(minute: number): string {
  const hour = Math.floor(minute / 60);
  const time = `${String(hour % 12 || 12)}:${String(minute % 60).padStart(2, '0')}`;
  return hour < 12 ? t('schedule-time.time-am', { time }) : t('schedule-time.time-pm', { time });
}

/** 예: "1월 5일 (화) 오전 8:00" */
export function describeMoment(at: number, timeZone: string): string {
  const { date, minute } = toLocal(at, timeZone);
  const { month, day, monthAndDay, weekday } = datePartsOf(new Date(date));
  return t('schedule-time.moment', {
    weekday,
    monthAndDay,
    time: describeMinute(minute),
    month,
    day,
  });
}

/** 그 시간대의 날짜(`2027-01-05`)와 자정부터 센 분입니다. */
export function localDateAndMinute(at: number, timeZone: string): { date: string; minute: number } {
  const { date, minute } = toLocal(at, timeZone);
  return { date: new Date(date).toISOString().slice(0, 10), minute };
}

const mondayFirst = (day: number) => (day + 6) % 7;

function runsOn(timing: Exclude<ScheduleTiming, { kind: 'once' }>, date: LocalDate): boolean {
  const day = new Date(date);
  switch (timing.kind) {
    case 'daily':
      return true;
    case 'weekdays':
      return day.getUTCDay() % 6 !== 0;
    case 'weekly':
      return timing.days.includes(day.getUTCDay());
    case 'monthly': {
      const lastDay = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0));
      return day.getUTCDate() === Math.min(timing.day, lastDay.getUTCDate());
    }
  }
}

function toEpoch(date: LocalDate, minute: number, timeZone: string): number {
  const local = date + minute * 60_000;
  // 하루 안에 시차가 바뀌더라도 앞뒤 하루의 시차 중 하나가 맞습니다.
  const before = offsetAt(local - DAY_MS, timeZone);
  const after = offsetAt(local + DAY_MS, timeZone);
  for (const offset of [before, after]) {
    if (offsetAt(local - offset, timeZone) === offset) return local - offset;
  }
  // 시계를 앞당겨 없어진 시각입니다. 앞당긴 만큼 뒤로 갑니다.
  return local - before;
}

/** 그 순간 현지 시각에서 UTC를 뺀 밀리초입니다. */
function offsetAt(at: number, timeZone: string): number {
  const second = Math.floor(at / 1000) * 1000;
  return readLocal(second, timeZone) - second;
}

const localDateOf = (at: number, timeZone: string): LocalDate => toLocal(at, timeZone).date;

function toLocal(at: number, timeZone: string): { date: LocalDate; minute: number } {
  const local = readLocal(at, timeZone);
  const date = Math.floor(local / DAY_MS) * DAY_MS;
  return { date, minute: Math.floor((local - date) / 60_000) };
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** 현지의 연월일시분초를 UTC로 읽은 값입니다. */
function readLocal(at: number, timeZone: string): number {
  const formatter =
    formatters.get(timeZone) ??
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
  formatters.set(timeZone, formatter);
  const parts = new Map(formatter.formatToParts(at).map(({ type, value }) => [type, value]));
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.get(type));
  return Date.UTC(
    read('year'),
    read('month') - 1,
    read('day'),
    read('hour'),
    read('minute'),
    read('second'),
  );
}
