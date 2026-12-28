import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { openRoom, send } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const button = (name: string | RegExp) => page.getByRole('button', { name });
const connect = () => page.getByRole('button', { name: '연결', exact: true });
const tab = (name: string) => page.getByRole('tab', { name });

function createPc() {
  const pc = new FakePc();
  pc.connectors.push(
    {
      id: 'mail',
      name: '메일',
      status: 'disconnected',
      description: '메일을 찾고 보냅니다.',
      category: '편지',
      recommended: true,
      permissions: [
        { title: '바로 해요', items: ['메일 찾기'] },
        { title: '승인을 받고 해요', items: ['메일 보내기'] },
      ],
      methods: [
        { id: 'a', name: '간단히 연결', description: '', ready: true, active: false },
        { id: 'b', name: '직접 로그인', description: '', ready: false, active: false },
      ],
    },
    { id: 'notes', name: '메모', status: 'connected', description: '메모를 찾습니다.' },
    { id: 'files', name: '파일', status: 'disconnected' },
  );
  return pc;
}

describe('연동 화면', () => {
  it('추천, 연결됨, 전체로 나누고 분류로도 검색합니다', async () => {
    await openSyncedApp(createPc());
    await button('연동').click();
    await expect.element(button(/^메일/)).toBeVisible();
    await expect.element(button(/^메모/)).not.toBeInTheDocument();
    await tab('연결됨').click();
    await expect.element(button(/^메모/)).toBeVisible();
    await expect.element(button(/^메일/)).not.toBeInTheDocument();
    await tab('전체').click();
    await expect.element(button(/^파일/)).toBeVisible();
    await page.getByRole('searchbox', { name: '연동 검색' }).fill('편지');
    await expect.element(button(/^메일/)).toBeVisible();
    await expect.element(button(/^파일/)).not.toBeInTheDocument();
  });

  it('권한을 보여 주고, 연결을 누르면 PC에서 로그인하라고 안내합니다', async () => {
    const { pc } = await openSyncedApp(createPc());
    await button('연동').click();
    await button(/^메일/).click();
    await expect.element(page.getByText('메일 보내기')).toBeVisible();
    await expect.element(button('직접 로그인')).not.toBeInTheDocument();
    await connect().click();
    await expect.element(page.getByText(/PC에 브라우저가 열리면/)).toBeVisible();
    expect(pc.requests.at(-1)).toMatchObject({ type: 'connector.connect', method: 'a' });

    pc.changeConnector('mail', { connecting: false, status: 'connected', account: 'me@a.b' });
    await expect.element(page.getByText('me@a.b')).toBeVisible();
    await button('연결 시험').click();
    await expect.element(page.getByText(/도구 3개/)).toBeVisible();

    pc.changeConnector('mail', { status: 'auth_required' });
    await expect.element(page.getByRole('dialog').getByText('다시 연결 필요')).toBeVisible();
    await expect.element(connect()).toBeVisible();
  });
});

describe('채팅의 연동', () => {
  it('새 채팅에서 켠 연동으로 시작하고, 연결하지 않은 것은 고를 수 없습니다', async () => {
    const { pc } = await openSyncedApp(createPc());
    await button('새 채팅').first().click();
    await button('연동: 연동 없이').click();
    await expect.element(page.getByRole('switch', { name: '메일' })).not.toBeInTheDocument();
    await page.getByRole('switch', { name: '메모' }).click();
    await button('닫기').click();
    await expect.element(button('연동: 메모')).toBeVisible();
    await send('찾아 줘');
    await expect
      .poll(() => pc.requests.find(({ type }) => type === 'room.create'))
      .toMatchObject({ connectorIds: ['notes'] });
  });

  it('하던 채팅에서도 켜고 끕니다', async () => {
    const pc = createPc();
    const roomId = pc.addRoom({ title: '여행', count: 2 });
    await openSyncedApp(pc);
    await openRoom('여행');
    await button(/메뉴|더 보기/).click();
    await button(/^연동/).last().click();
    const notes = page.getByRole('switch', { name: '메모' });
    await notes.click();
    await expect.element(notes).toBeChecked();
    expect(pc.rooms.get(roomId)?.connectorIds).toEqual(['notes']);
    await notes.click();
    await expect.element(notes).not.toBeChecked();
    expect(pc.rooms.get(roomId)?.connectorIds).toEqual([]);
  });
});
