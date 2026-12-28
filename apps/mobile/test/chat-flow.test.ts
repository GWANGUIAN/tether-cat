import { createId } from '@tethercat/link';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { goBack } from '../src/lib/back-stack.js';
import { input, openRoom, send } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

async function openChat() {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '회의록', count: 4 });
  const app = await openSyncedApp(pc);
  await openRoom('회의록');
  return { ...app, roomId };
}

const live = () => document.querySelector('[aria-live=polite].sr-only')?.textContent;

describe('상태', () => {
  it('보낸 메시지를 바로 보이고 보내는 중, 전달됨, 실패를 구분합니다', async () => {
    const { pc } = await openChat();
    pc.autoReceive = false;
    await send('첫 부탁');
    await expect.element(page.getByText('첫 부탁')).toBeVisible();
    await expect.element(page.getByText('보내는 중')).toBeVisible();
    pc.autoReceive = true;
    pc.failNext = new AppErrorException(createAppError('INVALID_INPUT', '메시지가 너무 깁니다.'));
    await send('둘째 부탁');
    await expect.element(page.getByText('메시지가 너무 깁니다.')).toBeVisible();
    await page.getByRole('button', { name: '다시 보내기' }).click();
    await expect.element(page.getByText('메시지가 너무 깁니다.')).not.toBeInTheDocument();
    await expect.element(page.getByText('전달됨').last()).toBeInTheDocument();
    expect(pc.sent()).toEqual(['첫 부탁', '둘째 부탁', '둘째 부탁']);
  });

  it('1초 안에 반응이 없으면 고양이와 상태 문장을 보여 주고 답변이 오면 치웁니다', async () => {
    const { pc, roomId } = await openChat();
    const runId = pc.startRun(roomId);
    expect(document.body.textContent).not.toContain('생각하고 있어요');
    await expect.element(page.getByText('생각하고 있어요')).toBeVisible();
    pc.write(roomId, runId, createId(), 0, '답변을 씁니다');
    await expect.element(page.getByText('생각하고 있어요')).not.toBeInTheDocument();
  });

  it('PC가 새 작업을 받지 않으면 메시지가 기다리는 이유를 알립니다', async () => {
    const { pc, roomId } = await openChat();
    pc.paused = true;
    pc.finishRun(roomId, pc.startRun(roomId));
    await send('나중에 할 일');
    await expect.element(page.getByText(/새 작업 받지 않기를 켰어요/)).toBeVisible();
    pc.paused = false;
    pc.startRun(roomId);
    await expect.element(page.getByText(/새 작업 받지 않기를 켰어요/)).not.toBeInTheDocument();
  });

  it('공백뿐인 답변은 빈 말풍선으로 보이지 않습니다', async () => {
    const { pc, roomId } = await openChat();
    const runId = pc.startRun(roomId);
    const blank = createId();
    pc.write(roomId, runId, blank, 0, '\n\n');
    pc.write(roomId, runId, createId(), 0, '진짜 답변');
    await expect.element(page.getByText('진짜 답변')).toBeVisible();
    expect(document.querySelector(`[data-row="${blank}"]`)).toBeNull();
  });

  it('짧은 끊김은 알리지 않고, 이어지면 얇은 안내만 보이며 쓰던 답변은 남깁니다', async () => {
    const { pc, roomId } = await openChat();
    const runId = pc.startRun(roomId);
    pc.write(roomId, runId, createId(), 0, '쓰다가 끊긴 답변');
    await expect.element(page.getByText('쓰다가 끊긴 답변')).toBeVisible();
    pc.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(document.body.textContent).not.toContain('PC와 연결하는 중');
    await expect
      .element(page.getByRole('main').getByText('PC와 연결하는 중').first())
      .toBeVisible();
    await expect.element(page.getByText('쓰다가 끊긴 답변')).toBeVisible();
    pc.connect();
    await expect
      .element(page.getByRole('main').getByText('PC와 연결하는 중'))
      .not.toBeInTheDocument();
  });

  it('끊긴 동안 쓴 메시지 3개를 연결된 뒤 순서대로 한 번씩 보냅니다', async () => {
    const { pc } = await openChat();
    pc.disconnect();
    for (const text of ['하나', '둘', '셋', '지울 것']) await send(text);
    await expect.element(page.getByText('연결되면 보내요').last()).toBeVisible();
    await page.getByRole('button', { name: '취소' }).last().click();
    await expect.element(page.getByText('지울 것')).not.toBeInTheDocument();
    pc.connect();
    await expect.poll(() => pc.sent()).toEqual(['하나', '둘', '셋']);
  });

  it('실패한 작업은 쉬운 말로 이유와 할 일을 알리고 이어서 다시 시도합니다', async () => {
    const { pc, roomId } = await openChat();
    pc.finishRun(roomId, pc.startRun(roomId), 'failed');
    await expect.element(page.getByText('사용 한도에 도달했습니다.')).toBeVisible();
    await expect.element(page.getByText('한도가 초기화된 뒤 다시 시도해 주세요.')).toBeVisible();
    await page.getByRole('button', { name: '다시 시도' }).click();
    await expect.poll(() => pc.sent()).toEqual(['다시 시도해 주세요.']);
  });

  it('화면 낭독기에는 완성된 답변만 알립니다', async () => {
    const { pc, roomId } = await openChat();
    const runId = pc.startRun(roomId);
    const id = createId();
    pc.write(roomId, runId, id, 0, '쓰는 중인 **글');
    await expect.element(page.getByText(/^쓰는 중인/)).toBeVisible();
    expect(live()).toBe('');
    pc.answer(roomId, '쓰는 중인 **글**입니다.', id);
    await expect.poll(live).toBe('답변: 쓰는 중인 글입니다.');
  });
});

describe('새 채팅과 방 목록', () => {
  it('첫 메시지를 보내면 고른 폴더와 모델로 방을 만들고 다음에도 기억합니다', async () => {
    const pc = new FakePc();
    pc.workspaces.push({ id: createId(), name: '문서', permissionMode: 'read_only' });
    await openSyncedApp(pc);
    await page.getByRole('button', { name: '새 채팅' }).click();
    await page.getByRole('button', { name: '작업할 폴더: 폴더 없이' }).click();
    await page.getByRole('radio', { name: '문서' }).click();
    // 폴더에서 정한 권한으로 시작하고, 이 채팅에서만 바꿀 수 있습니다.
    await page.getByRole('button', { name: '권한: 읽기 전용' }).click();
    await page.getByRole('radio', { name: '편집 자동 허용' }).click();
    await page.getByRole('button', { name: '모델: 기본 모델' }).click();
    await page.getByRole('radio', { name: 'Sonnet' }).click();
    expect(pc.requests.filter(({ type }) => type === 'room.create')).toEqual([]);
    await send('README를 읽어 줘');
    await expect.poll(() => pc.sent()).toEqual(['README를 읽어 줘']);
    expect(pc.requests.find(({ type }) => type === 'room.create')).toMatchObject({
      workspaceId: pc.workspaces[0]?.id,
      model: 'sonnet',
      permissionMode: 'auto_edit',
    });
    await expect.element(page.getByText('README를 읽어 줘')).toBeVisible();
    await page.getByRole('button', { name: '뒤로' }).click();
    await page.getByRole('button', { name: '새 채팅', exact: true }).last().click();
    await expect.element(page.getByRole('button', { name: '작업할 폴더: 문서' })).toBeVisible();
    await expect.element(page.getByRole('button', { name: '권한: 읽기 전용' })).toBeVisible();
    await expect.element(input()).toHaveValue('');
  });

  it('연결되지 않아도 새 채팅을 쓰고, 연결되면 만들어집니다', async () => {
    const pc = new FakePc();
    pc.addRoom({ title: '회의록', count: 2 });
    await openSyncedApp(pc);
    pc.disconnect();
    await page.getByRole('button', { name: '새 채팅' }).click();
    await send('나중에 할 일');
    await expect.element(page.getByText('연결되면 보내요')).toBeVisible();
    await page.getByRole('button', { name: '뒤로' }).click();
    await expect.element(page.getByText('보내기 전: 나중에 할 일')).toBeVisible();
    await page.getByRole('list').getByRole('button', { name: '새 채팅' }).click();
    pc.connect();
    await expect.poll(() => pc.sent()).toEqual(['나중에 할 일']);
    expect(pc.rooms.size).toBe(2);
  });

  it('이름을 바꾸고, 보관했다가 되돌립니다', async () => {
    const pc = new FakePc();
    pc.addRoom({ title: '회의록', count: 2 });
    await openSyncedApp(pc);
    await page.getByRole('button', { name: '회의록' }).click({ button: 'right' });
    await page.getByRole('button', { name: '이름 바꾸기' }).click();
    await userEvent.fill(page.getByRole('textbox', { name: '채팅방 이름' }), '주간 회의');
    await page.getByRole('button', { name: '저장' }).click();
    await openRoom('주간 회의');
    await page.getByRole('button', { name: '더 보기' }).click();
    await page.getByRole('button', { name: /^보관/ }).click();
    await expect.element(page.getByText('아직 대화가 없어요')).toBeVisible();
    await page.getByRole('button', { name: '되돌리기' }).click();
    await expect.element(page.getByRole('button', { name: '주간 회의' })).toBeVisible();
  });

  it('진행 중인 방을 따로 보이고 읽지 않은 답변과 마지막 글을 보여 줍니다', async () => {
    const pc = new FakePc();
    const roomId = pc.addRoom({ title: '회의록', count: 2 });
    pc.addRoom({ title: '여행', count: 2 });
    await openSyncedApp(pc);
    pc.startRun(roomId);
    pc.answer(roomId, '**회의록** 세 개를 찾았습니다.');
    const active = page.getByRole('list', { name: '진행 중 채팅방' });
    await expect.element(active.getByText('회의록 세 개를 찾았습니다.')).toBeVisible();
    await expect.element(active.getByText('읽지 않은 메시지 1개')).toBeInTheDocument();
    await openRoom('회의록');
    await page.getByRole('button', { name: '뒤로' }).click();
    await expect.element(active.getByText(/읽지 않은/)).not.toBeInTheDocument();
  });
});

describe('메시지 메뉴와 뒤로 가기', () => {
  it('길게 눌러 복사하고 글자를 고르고 링크를 엽니다', async () => {
    const { pc, roomId, platform } = await openChat();
    pc.answer(roomId, '자료는 [여기](https://example.com/a)에 있습니다.');
    const answer = page
      .getByRole('paragraph')
      .filter({ hasText: /^자료는/ })
      .first();
    await answer.click({ button: 'right' });
    await page.getByRole('button', { name: '복사' }).click();
    expect(platform.copyText).toHaveBeenCalledWith(
      '자료는 [여기](https://example.com/a)에 있습니다.',
    );
    await answer.click({ button: 'right' });
    await page.getByRole('button', { name: 'example.com 열기' }).click();
    expect(platform.openLink).toHaveBeenCalledWith('https://example.com/a');
    await answer.click({ button: 'right' });
    await page.getByRole('button', { name: '글자 선택' }).click();
    const text = page
      .getByRole('dialog')
      .getByText(/^자료는/)
      .element();
    expect(getComputedStyle(text).userSelect).not.toBe('none');
  });

  it('뒤로 가기는 메뉴, 채팅방 순서로 닫습니다', async () => {
    await openChat();
    await page.getByText('질문 3').click({ button: 'right' });
    await expect.element(page.getByRole('dialog')).toBeVisible();
    goBack();
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(input()).toBeVisible();
    goBack();
    await expect.element(page.getByRole('heading', { name: '채팅' })).toBeVisible();
    await expect.element(input()).not.toBeInTheDocument();
    await expect.poll(goBack).toBe(false);
  });

  it('글자 크기 200%와 폭 360~900px에서 가로로 넘치지 않습니다', async () => {
    const { pc, roomId } = await openChat();
    pc.answer(roomId, '긴주소https://example.com/'.repeat(8));
    const runId = pc.startRun(roomId);
    pc.finishRun(roomId, runId, 'failed');
    document.documentElement.style.fontSize = '200%';
    try {
      for (const width of [360, 600, 900]) {
        await page.viewport(width, 740);
        await expect.element(input()).toBeVisible();
        for (const element of document.querySelectorAll(
          'main, header, [data-chat-scroller], [data-row]',
        )) {
          expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1);
        }
      }
    } finally {
      document.documentElement.style.fontSize = '';
    }
  });
});
