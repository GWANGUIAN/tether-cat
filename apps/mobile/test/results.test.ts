import { createId } from '@tethercat/link';
import {
  AppErrorException,
  type Card,
  createAppError,
  presentCard,
  type StepKind,
} from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { goBack } from '../src/lib/back-stack.js';
import { openRoom } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openApp, openSyncedApp } from './render-app.js';

async function openChat() {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '여행', count: 2 });
  const app = await openSyncedApp(pc);
  await openRoom('여행');
  return { ...app, roomId, show: (card: Card) => showCard(pc, roomId, card) };
}

const showCard = (pc: FakePc, roomId: string, card: Card, runId?: string) =>
  pc.add(roomId, {
    type: 'card.presented',
    card: presentCard(card),
    ...(runId !== undefined && { runId }),
  });

function addSteps(pc: FakePc, roomId: string, runId: string, count: number, failedAt?: number) {
  const kinds: StepKind[] = ['file', 'web', 'command'];
  for (let i = 1; i <= count; i++) {
    const stepId = `step-${i}`;
    const kind = kinds[i % 3] ?? 'other';
    pc.add(roomId, { type: 'step.started', runId, stepId, kind, label: `${i}번째 일` });
    pc.add(roomId, {
      type: 'step.finished',
      runId,
      stepId,
      status: i === failedAt ? 'failed' : 'done',
    });
  }
}

const button = (name: string | RegExp) => page.getByRole('button', { name });
const trip: Card = {
  kind: 'table',
  title: '여행지 비교',
  columns: [{ label: '곳' }, { label: '비용', align: 'end' }],
  rows: [
    ['제주', '45만 원'],
    ['부산', '28만 원'],
  ],
  highlightRow: 1,
};

describe('카드', () => {
  it('종류마다 화면을 보여 주고, 모르는 카드는 글로 보여 줍니다', async () => {
    const { pc, roomId, show } = await openChat();
    show(trip);
    await expect.element(page.getByRole('table', { name: '여행지 비교' })).toBeVisible();
    await expect.element(page.getByText('추천')).toBeVisible();
    show({ kind: 'notice', tone: 'warning', title: '1월 3일까지예요', body: '지나면 취소돼요.' });
    await expect.element(page.getByText('지나면 취소돼요.')).toBeVisible();
    const chart = { kind: 'chart', points: [1, 2], fallbackText: '지출이 늘었습니다.' };
    // 더 새 버전의 PC가 보낸 카드입니다. 링크는 받은 값을 이렇게 바꿔 전합니다.
    pc.add(roomId, {
      type: 'card.presented',
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      card: {
        kind: 'unknown',
        originalKind: chart.kind,
        fallbackText: chart.fallbackText,
      } as never,
    });
    await expect.element(page.getByText('지출이 늘었습니다.')).toBeVisible();
  });

  const bigTable: Card = {
    kind: 'table',
    columns: Array.from({ length: 10 }, (_, index) => ({ label: `열 ${index}` })),
    rows: Array.from({ length: 1000 }, (_row, row) =>
      Array.from({ length: 10 }, (_column, column) => `${row}-${column}`),
    ),
  };

  it('아주 큰 표는 일부만 그리고, 펼칠 수 있습니다', async () => {
    const { show } = await openChat();
    show(bigTable);
    await expect.element(page.getByText('0-0', { exact: true })).toBeVisible();
    expect(document.querySelectorAll('tbody tr')).toHaveLength(8);
    await button('992개 더 보기').click();
    await expect.element(page.getByText('999-9', { exact: true })).toBeInTheDocument();
  });

  // 느린 CI에서는 다른 테스트에 CPU를 빼앗긴 시간까지 잽니다. 정말 무거우면 다시 해도 느립니다.
  it('아주 큰 표를 받아도 화면이 멈추지 않습니다', { retry: 2 }, async () => {
    const { show } = await openChat();
    const longTasks: number[] = [];
    const observer = new PerformanceObserver((list) => {
      longTasks.push(...list.getEntries().map(({ duration }) => duration));
    });
    observer.observe({ type: 'longtask' });
    show(bigTable);
    await expect.element(page.getByText('0-0', { exact: true })).toBeVisible();
    observer.disconnect();
    // 화면이 멈췄다고 느끼지 않는 한계를 넉넉히 잡았습니다.
    expect(Math.max(0, ...longTasks)).toBeLessThan(500);
  });

  it('선택지를 누르면 내 메시지로 보내고, 지난 선택지는 누를 수 없습니다', async () => {
    const { pc, show } = await openChat();
    show({
      kind: 'choices',
      prompt: '더 알아볼까요?',
      options: [
        { label: '숙소', message: '숙소도 알아봐 줘' },
        { label: '교통', message: '교통편도 알아봐 줘' },
      ],
    });
    await button('숙소').click();
    await expect.element(page.getByText('숙소도 알아봐 줘')).toBeVisible();
    await expect.element(button('숙소')).toBeDisabled();
    await expect.element(button('교통')).toBeDisabled();
    expect(pc.sent()).toEqual(['숙소도 알아봐 줘']);
  });
});

describe('진행과 과정', () => {
  it('작업 중에는 지금 단계와 할 일을 보이고, 끝나면 한 줄로 접습니다', async () => {
    const { pc, roomId } = await openChat();
    const runId = pc.startRun(roomId);
    addSteps(pc, roomId, runId, 2);
    pc.add(roomId, {
      type: 'plan.updated',
      runId,
      items: [
        { text: '후보 고르기', status: 'completed' },
        { text: '비용 비교하기', status: 'in_progress' },
      ],
    });
    pc.add(roomId, {
      type: 'step.started',
      runId,
      stepId: 'now',
      kind: 'web',
      label: '숙소를 찾는 중',
    });
    await expect.element(button(/숙소를 찾는 중/)).toBeVisible();
    await expect.element(page.getByText(/비용 비교하기/)).toBeVisible();
    showCard(pc, roomId, trip, runId);
    pc.finishRun(roomId, runId);
    await expect.element(button('과정 보기 · 3단계 · 1시간 0분')).toBeVisible();
    await expect.element(page.getByText(/비용 비교하기/)).not.toBeInTheDocument();
    // 결과가 과정보다 먼저 보입니다.
    const tableTop = page.getByRole('table').element().getBoundingClientRect().top;
    expect(tableTop).toBeLessThan(
      button(/과정 보기/)
        .element()
        .getBoundingClientRect().top,
    );
  });

  it('200단계를 묶어 보여 주고 펼치며, 실패한 단계는 접지 않습니다', async () => {
    const { pc, roomId } = await openChat();
    const runId = pc.startRun(roomId);
    addSteps(pc, roomId, runId, 200, 77);
    pc.answer(roomId, '끝났습니다.');
    showCard(pc, roomId, trip, runId);
    pc.finishRun(roomId, runId);
    await button(/과정 보기 · 200단계/).click();
    const sheet = page.getByRole('dialog', { name: '작업 상세' });
    await expect.element(sheet.getByText(/^77번째 일/)).toBeVisible();
    expect(sheet.element().querySelectorAll('li').length).toBeLessThan(25);
    await expect.element(sheet.getByText(/^1번째 일/)).not.toBeInTheDocument();
    await sheet
      .getByRole('button', { name: /여러 작업/ })
      .first()
      .click();
    await expect.element(sheet.getByText(/^1번째 일/)).toBeVisible();

    await sheet.getByRole('tab', { name: '결과' }).click();
    await expect.element(sheet.getByRole('table', { name: '여행지 비교' })).toBeVisible();
    goBack();
    await expect.element(sheet).not.toBeInTheDocument();
  });

  it('앱을 다시 켜면 PC와 이어지기 전에도 같은 화면입니다', async () => {
    const { pc, client, store, roomId } = await openChat();
    const runId = pc.startRun(roomId);
    addSteps(pc, roomId, runId, 3);
    showCard(pc, roomId, trip, runId);
    pc.finishRun(roomId, runId);
    await expect.element(button(/과정 보기/)).toBeVisible();
    const before = document.querySelector('[data-chat-scroller]')?.textContent;
    await client.stop();
    await openApp({ pc, store });
    await openRoom('여행');
    await expect.element(button(/과정 보기/)).toBeVisible();
    expect(document.querySelector('[data-chat-scroller]')?.textContent).toBe(before);
  });
});

async function ask() {
  const app = await openChat();
  const runId = app.pc.startRun(app.roomId);
  const requestId = createId();
  app.pc.add(app.roomId, {
    type: 'question.requested',
    runId,
    requestId,
    expiresAt: Date.now() + 60_000,
    questions: [
      {
        id: '0',
        text: '언제 가세요?',
        options: [{ label: '토요일' }, { label: '일요일' }],
        multiSelect: false,
        allowText: true,
      },
    ],
  });
  await expect.element(page.getByText('언제 가세요?').first()).toBeVisible();
  return { ...app, runId, requestId };
}

describe('질문', () => {
  it('고른 답을 보내고, 끝나면 고른 답을 보여 줍니다', async () => {
    const { pc, roomId, runId, requestId } = await ask();
    await expect.element(button('답하기')).toBeDisabled();
    await page.getByRole('radio', { name: '토요일' }).click();
    await button('답하기').click();
    await expect.element(page.getByText('답을 전하고 있어요')).toBeVisible();
    expect(pc.requests.at(-1)).toMatchObject({
      type: 'question.respond',
      requestId,
      answers: { 0: ['토요일'] },
    });
    pc.add(roomId, {
      type: 'request.resolved',
      runId,
      requestId,
      outcome: 'answered',
      answers: { 0: ['토요일'] },
    });
    await expect.element(page.getByText('답했어요')).toBeVisible();
    await expect.element(page.getByText('토요일')).toBeVisible();
    await expect.element(button('답하기')).not.toBeInTheDocument();
  });

  it('보내지 못하면 다시 답할 수 있고, 끊긴 동안에는 막습니다', async () => {
    const { pc } = await ask();
    await userEvent.fill(page.getByRole('textbox', { name: /직접 입력/ }), '월요일');
    pc.failNext = new AppErrorException(createAppError('PC_OFFLINE', 'PC와 끊겼습니다.'));
    await button('답하기').click();
    await expect.element(page.getByText('PC와 끊겼습니다.')).toBeVisible();
    await expect.element(button('답하기')).toBeEnabled();
    pc.disconnect();
    await expect.element(page.getByText('PC와 연결되면 답할 수 있어요')).toBeVisible();
    await expect.element(button('답하기')).toBeDisabled();
    pc.connect();
    await button('답하기').click();
    expect(pc.requests.at(-1)).toMatchObject({ answers: { 0: ['월요일'] } });
  });
});

async function openFile(
  name: string,
  mime: string,
  data: Uint8Array,
  prepare?: (pc: FakePc) => void,
) {
  const app = await openChat();
  const blobId = createId();
  app.pc.files.set(blobId, data);
  prepare?.(app.pc);
  app.show({ kind: 'files', files: [{ name, blobId, size: data.length, mime }] });
  await button(name).click();
  return { ...app, sheet: page.getByRole('dialog', { name }) };
}

describe('파일', () => {
  it('글은 미리 보고, 저장하거나 공유합니다', async () => {
    const data = new TextEncoder().encode('<b>회의</b> 요약');
    const { sheet, platform } = await openFile('요약.html', 'text/html', data);
    // HTML도 실행하지 않고 글자로 보여 줍니다.
    await expect.element(sheet.getByText('<b>회의</b> 요약')).toBeVisible();
    await sheet.getByRole('button', { name: '저장' }).click();
    await expect.element(page.getByText('저장했습니다')).toBeVisible();
    await sheet.getByRole('button', { name: '공유' }).click();
    const file = { name: '요약.html', mime: 'text/html', data };
    expect(platform.saveFile).toHaveBeenCalledWith(file);
    await expect.poll(() => platform.shareFile.mock.calls).toEqual([[file]]);
  });

  it('큰 파일은 진행률을 보이고, 취소한 뒤 다시 받을 수 있습니다', async () => {
    const held: (() => void)[] = [];
    let chunks = 0;
    const data = new Uint8Array(500 * 1024);
    const { sheet } = await openFile('자료.zip', 'application/zip', data, (pc) => {
      pc.beforeChunk = () => {
        chunks++;
        // 첫 조각은 바로 보내고 두 번째부터 붙잡아 둡니다.
        return chunks === 2 ? new Promise((resolve) => held.push(resolve)) : Promise.resolve();
      };
    });
    await expect.element(sheet.getByText('192KB / 500KB')).toBeVisible();
    await sheet.getByRole('button', { name: '받기 취소' }).click();
    await expect.element(sheet.getByText('파일 받기를 취소했어요')).toBeVisible();
    held.shift()?.();
    await sheet.getByRole('button', { name: '다시 받기' }).click();
    await expect.element(sheet.getByText(/미리 볼 수 없어요/)).toBeVisible();
    await expect.element(sheet.getByRole('button', { name: '저장' })).toBeVisible();
  });

  it('사진은 바로 보이고, 깨진 사진은 저장할 수만 있습니다', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"/>';
    const { sheet, pc, show } = await openFile(
      '그림.svg',
      'image/svg+xml',
      new TextEncoder().encode(svg),
    );
    const image = sheet.getByRole('img', { name: '그림.svg' });
    await expect.element(image).toHaveProperty('naturalWidth', 40);
    goBack();
    await expect.element(sheet).not.toBeInTheDocument();

    const blobId = createId();
    pc.files.set(blobId, new Uint8Array(10));
    show({ kind: 'files', files: [{ name: '깨짐.png', blobId, size: 10, mime: 'image/png' }] });
    await button('깨짐.png').click();
    await expect.element(page.getByText(/미리 볼 수 없어요/)).toBeVisible();
  });
});
