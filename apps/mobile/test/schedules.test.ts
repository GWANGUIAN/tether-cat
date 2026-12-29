import { AppErrorException, createAppError, type ScheduleSummary } from '@tethercat/protocol';
import { createId } from '@tethercat/link';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const field = (name: string) => page.getByRole('textbox', { name });
const openSchedules = async () => {
  await button('설정').click();
  await button('예약').click();
};
const last = (pc: FakePc) => pc.requests.at(-1);

const morning = (): ScheduleSummary => ({
  id: createId(),
  name: '아침 일정',
  prompt: '오늘 일정 알려 줘',
  timing: { kind: 'daily', time: 480 },
  timeZone: 'Asia/Seoul',
  connectorIds: [],
  permissionMode: 'ask',
  missed: 'skip',
  enabled: true,
  stopped: false,
  nextRunAt: Date.parse('2027-01-05T08:00:00+09:00'),
});

it('요일과 시각을 골라 만들며, 저장하기 전에 다음 실행과 예상 횟수를 보여 줍니다', async () => {
  const pc = new FakePc();
  await openSyncedApp(pc);
  await openSchedules();
  await expect.element(page.getByText('예약한 작업이 없어요')).toBeVisible();
  await button('예약 만들기').first().click();
  await expect.element(button('저장')).toBeDisabled();
  await userEvent.fill(field('이름'), '주간 보고');
  await userEvent.fill(field('할 일'), '이번 주에 한 일을 정리해 줘');
  await expect.element(page.getByText(/앞으로 30일 동안 30번 실행해요/)).toBeVisible();

  await page.getByRole('combobox', { name: '반복' }).click();
  await page.getByRole('option', { name: '매주' }).click();
  await button('금요일').click();
  await button('월요일').click();
  await page.getByLabelText('시각').fill('17:30');
  await expect.element(page.getByText(/다음 실행: .*\(금\) 오후 5:30/)).toBeVisible();
  await expect.element(page.getByText(/앞으로 30일 동안 [45]번 실행해요/)).toBeVisible();
  await page.getByRole('switch', { name: '늦게라도 실행' }).click();
  await button('저장').click();

  await expect.element(button('주간 보고')).toBeVisible();
  await expect.element(page.getByText(/매주 금 오후 5:30/)).toBeVisible();
  expect(last(pc)).toMatchObject({
    type: 'schedule.save',
    schedule: {
      name: '주간 보고',
      timing: { kind: 'weekly', days: [5], time: 1050 },
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      permissionMode: 'ask',
      missed: 'run_late',
    },
  });
});

it('PC가 저장을 거절하면 이유를 보여 주고 쓰던 내용을 남깁니다', async () => {
  const pc = new FakePc();
  await openSyncedApp(pc);
  await openSchedules();
  await button('예약 만들기').first().click();
  await userEvent.fill(field('이름'), '너무 잦은 예약');
  await userEvent.fill(field('할 일'), '확인해 줘');
  pc.failNext = new AppErrorException(createAppError('INVALID_INPUT', '예약이 너무 잦습니다.'));
  await button('저장').click();
  await expect.element(page.getByText('예약이 너무 잦습니다.')).toBeVisible();
  await expect.element(field('이름')).toHaveValue('너무 잦은 예약');
  expect(pc.schedules).toEqual([]);
});

it('끄고, 지금 실행하고, 기록을 보고, 고치고, 결과 채팅을 열고, 삭제합니다', async () => {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '예약 결과', count: 2 });
  const schedule = { ...morning(), roomId };
  pc.schedules = [schedule];
  pc.scheduleRuns = [
    {
      id: createId(),
      dueAt: Date.parse('2027-01-04T08:00:00+09:00'),
      status: 'skipped',
      manual: false,
      message: 'PC가 꺼져 있었습니다.',
    },
  ];
  await openSyncedApp(pc);
  await openSchedules();
  await expect.element(page.getByText(/다음 실행: 1월 5일 \(화\) 오전 8:00/)).toBeVisible();
  await button('아침 일정').click();

  await page.getByRole('switch', { name: '예약 켜기' }).click();
  await expect.element(page.getByRole('dialog').getByText('꺼져 있어요')).toBeVisible();
  expect(last(pc)).toMatchObject({ type: 'schedule.set_enabled', enabled: false });

  await button('지금 실행').click();
  await expect.element(page.getByText('실행을 시작했어요').first()).toBeVisible();
  expect(last(pc)).toMatchObject({ type: 'schedule.run', scheduleId: schedule.id });

  await button('실행 기록').click();
  await expect.element(page.getByText('1월 4일 (월) 오전 8:00')).toBeVisible();
  await expect.element(page.getByText('건너뜀')).toBeVisible();
  await expect.element(page.getByText('PC가 꺼져 있었습니다.')).toBeVisible();
  await button('닫기').click();

  await button('아침 일정').click();
  await button('수정').click();
  await expect.element(field('할 일')).toHaveValue('오늘 일정 알려 줘');
  await expect.element(page.getByLabelText('시각')).toHaveValue('08:00');
  await userEvent.fill(field('이름'), '새 이름');
  await button('저장').click();
  await expect.element(button('새 이름')).toBeVisible();
  expect(pc.schedules).toMatchObject([
    { id: schedule.id, enabled: false, timing: schedule.timing },
  ]);

  pc.changeSchedule(schedule.id, { roomId });
  await button('새 이름').click();
  await button('결과 채팅 열기').click();
  await expect.element(button('더 보기')).toBeVisible();
  await button('뒤로').click();

  await button('새 이름').click();
  await button('삭제').click();
  expect(pc.schedules).toHaveLength(1);
  await page.getByRole('alertdialog').getByRole('button', { name: '삭제' }).click();
  await expect.element(page.getByText('예약한 작업이 없어요')).toBeVisible();
  expect(pc.schedules).toEqual([]);
});

it('연달아 실패해 멈췄으면 이유를 보여 주고, 끊기면 바꾸지 못하게 합니다', async () => {
  const pc = new FakePc();
  const { nextRunAt: _, ...schedule } = morning();
  pc.schedules = [
    {
      ...schedule,
      enabled: false,
      stopped: true,
      lastRun: {
        id: createId(),
        dueAt: 1,
        status: 'failed',
        manual: false,
        message: '한도를 다 썼습니다.',
      },
    },
  ];
  await openSyncedApp(pc);
  await openSchedules();
  await expect.element(page.getByText('멈춤', { exact: true })).toBeVisible();
  await button('아침 일정').click();
  await expect.element(page.getByText(/한도를 다 썼습니다/)).toBeVisible();
  pc.disconnect();
  await expect.element(page.getByRole('switch', { name: '예약 켜기' })).toBeDisabled();
  await expect.element(button('지금 실행')).toBeDisabled();
});

it('에이전트가 만든 예약은 승인 카드에서 내용을 보고 허용하며, 예약한 작업임을 표시합니다', async () => {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '아침 일정' });
  const runId = pc.startRun(roomId, 'schedule');
  pc.add(roomId, {
    type: 'approval.requested',
    runId,
    requestId: createId(),
    risk: 'schedule',
    title: '예약 만들기',
    preview: { facts: [{ label: '언제', value: '매일 오전 8:00' }], body: '일정 알려 줘' },
    expiresAt: Date.now() + 600_000,
  });
  await openSyncedApp(pc);
  await button(/^아침 일정/).click();
  await expect.element(page.getByText('매일 오전 8:00')).toBeVisible();
  await button('예약하기').click();
  expect(last(pc)).toMatchObject({ type: 'approval.respond', decision: 'allow' });
  pc.finishRun(roomId, runId);
  await expect.element(page.getByText('예약한 작업')).toBeVisible();
});
