import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  countRuns,
  describeMoment,
  describeTiming,
  nextOccurrence,
  occurrencesBetween,
} from './schedule-time.js';
import { setLanguage } from '@tethercat/i18n';
import type { ScheduleTiming } from './schedules.js';

const SEOUL = 'Asia/Seoul';
const NEW_YORK = 'America/New_York';
const at8 = 8 * 60;
const iso = (at: number | undefined) => (at === undefined ? undefined : new Date(at).toISOString());
/** `count`번 이어지는 실행 시각입니다. */
const series = (timing: ScheduleTiming, timeZone: string, from: string, count: number) => {
  const found: (string | undefined)[] = [];
  let at = Date.parse(from);
  for (let i = 0; i < count; i++) {
    const next = nextOccurrence(timing, timeZone, at);
    found.push(iso(next));
    if (next === undefined) break;
    at = next;
  }
  return found;
};

describe('시간대', () => {
  it('같은 "매일 오전 8시"도 시간대마다 다른 순간입니다', () => {
    const daily = { kind: 'daily', time: at8 } as const;
    expect(series(daily, SEOUL, '2027-01-04T22:59:59Z', 2)).toEqual([
      '2027-01-04T23:00:00.000Z',
      '2027-01-05T23:00:00.000Z',
    ]);
    expect(series(daily, NEW_YORK, '2027-01-04T22:59:59Z', 1)).toEqual([
      '2027-01-05T13:00:00.000Z',
    ]);
  });

  it('요일과 날짜는 UTC가 아니라 그 시간대의 달력으로 봅니다', () => {
    // 서울의 월요일 오전 8시는 UTC로 일요일 밤입니다.
    expect(
      series({ kind: 'weekly', days: [1], time: at8 }, SEOUL, '2027-01-01T00:00:00Z', 2),
    ).toEqual(['2027-01-03T23:00:00.000Z', '2027-01-10T23:00:00.000Z']);
    expect(series({ kind: 'monthly', day: 1, time: 0 }, SEOUL, '2027-01-31T00:00:00Z', 1)).toEqual([
      '2027-01-31T15:00:00.000Z',
    ]);
  });

  it('서머타임이 바뀌어도 현지의 같은 시각에 실행합니다', () => {
    const daily = { kind: 'daily', time: at8 } as const;
    expect(series(daily, NEW_YORK, '2027-03-13T00:00:00Z', 2)).toEqual([
      '2027-03-13T13:00:00.000Z',
      '2027-03-14T12:00:00.000Z',
    ]);
  });

  it('서머타임으로 없어진 시각은 뒤로 미루고, 두 번 있는 시각은 한 번만 실행합니다', () => {
    const at230 = { kind: 'daily', time: 150 } as const;
    // 2027-03-14 02:30은 없어서 03:30(EDT)에 실행합니다.
    expect(series(at230, NEW_YORK, '2027-03-14T00:00:00Z', 2)).toEqual([
      '2027-03-14T07:30:00.000Z',
      '2027-03-15T06:30:00.000Z',
    ]);
    // 2027-11-07 01:30은 두 번 있습니다.
    const at130 = { kind: 'daily', time: 90 } as const;
    expect(series(at130, NEW_YORK, '2027-11-07T00:00:00Z', 2)).toEqual([
      '2027-11-07T05:30:00.000Z',
      '2027-11-08T06:30:00.000Z',
    ]);
  });
});

describe('되풀이', () => {
  it('매월 31일은 그날이 없는 달의 마지막 날에 실행합니다', () => {
    const monthly = { kind: 'monthly', day: 31, time: at8 } as const;
    expect(series(monthly, 'UTC', '2028-01-01T00:00:00Z', 5)).toEqual([
      '2028-01-31T08:00:00.000Z',
      '2028-02-29T08:00:00.000Z',
      '2028-03-31T08:00:00.000Z',
      '2028-04-30T08:00:00.000Z',
      '2028-05-31T08:00:00.000Z',
    ]);
    expect(series(monthly, 'UTC', '2027-02-01T00:00:00Z', 1)).toEqual(['2027-02-28T08:00:00.000Z']);
  });

  it('평일은 주말을 건너뛰고 해가 바뀌어도 이어집니다', () => {
    expect(series({ kind: 'weekdays', time: at8 }, 'UTC', '2027-12-31T08:00:00Z', 2)).toEqual([
      '2028-01-03T08:00:00.000Z',
      '2028-01-04T08:00:00.000Z',
    ]);
  });

  it('한 번 실행하는 예약은 지난 시각이면 다음이 없습니다', () => {
    const once = { kind: 'once', date: '2027-01-05', time: at8 } as const;
    expect(series(once, SEOUL, '2027-01-01T00:00:00Z', 2)).toEqual([
      '2027-01-04T23:00:00.000Z',
      undefined,
    ]);
  });

  it('30일 동안의 횟수를 셉니다', () => {
    const from = Date.parse('2027-01-01T00:00:00Z');
    expect(countRuns({ kind: 'daily', time: at8 }, SEOUL, from)).toBe(30);
    expect(countRuns({ kind: 'weekly', days: [1, 3], time: at8 }, SEOUL, from)).toBe(8);
    expect(countRuns({ kind: 'once', date: '2027-06-01', time: 0 }, SEOUL, from)).toBe(0);
    const daily = { kind: 'daily', time: 0 } as const;
    const day = 24 * 60 * 60_000;
    expect(occurrencesBetween(daily, 'UTC', from, from + day)).toEqual([from + day]);
  });
});

it('사람이 읽는 말로 적습니다', () => {
  expect(describeTiming({ kind: 'weekly', days: [0, 3, 1, 1], time: 0 })).toBe(
    '매주 월·수·일 오전 12:00',
  );
  expect(describeTiming({ kind: 'monthly', day: 31, time: 12 * 60 + 5 })).toBe(
    '매월 31일 오후 12:05 (없는 달은 마지막 날)',
  );
  expect(describeTiming({ kind: 'once', date: '2027-01-05', time: at8 })).toBe(
    '2027년 1월 5일 오전 8:00 한 번',
  );
  expect(describeMoment(Date.parse('2027-01-04T23:00:00Z'), SEOUL)).toBe('1월 5일 (화) 오전 8:00');
});

describe('영어', () => {
  afterEach(() => setLanguage('ko'));

  it('오전과 오후를 시각 뒤에 적습니다', () => {
    setLanguage('en');
    expect(describeTiming({ kind: 'daily', time: at8 })).toBe('Daily at 8:00 AM');
    expect(describeTiming({ kind: 'once', date: '2027-01-05', time: 12 * 60 + 5 })).toBe(
      'Once on Jan 5, 2027 at 12:05 PM',
    );
  });

  it('요일은 파일을 불러올 때의 언어로 정해집니다', async () => {
    vi.resetModules();
    const { setLanguage: setNextLanguage } = await import('@tethercat/i18n');
    setNextLanguage('en');
    const english = await import('./schedule-time.js');
    expect(english.describeTiming({ kind: 'weekly', days: [3, 1], time: at8 })).toBe(
      'Every Mon, Wed at 8:00 AM',
    );
    expect(english.describeTiming({ kind: 'monthly', day: 5, time: at8 })).toBe(
      'Monthly on day 5 at 8:00 AM',
    );
    expect(english.describeTiming({ kind: 'monthly', day: 31, time: at8 })).toBe(
      'Monthly on day 31 at 8:00 AM (last day in shorter months)',
    );
    expect(english.describeMoment(Date.parse('2027-01-04T23:00:00Z'), SEOUL)).toBe(
      'Tue, Jan 5, 8:00 AM',
    );
  });
});
