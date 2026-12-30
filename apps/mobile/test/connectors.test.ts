import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { openRoom, send } from './chat-screen.js';
import { CONNECTOR_LINK, FakePc, LOGIN_CODE, LOGIN_LINK, LOGIN_STATE } from './fake-pc.js';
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

const addClaude = () => {
  const pc = createPc();
  const method = { description: '', ready: true, active: false };
  pc.connectors.push({
    id: 'docs',
    name: '문서',
    status: 'disconnected',
    recommended: true,
    methods: [
      { id: 'remote-mcp', name: '직접 로그인해서 연결', openOn: ['pc'], ...method },
      { id: 'claude-ai', name: 'claude.ai', openOn: ['pc', 'phone'], ...method },
    ],
  });
  return pc;
};
const setHidden = (value: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value });
  document.dispatchEvent(new Event('visibilitychange'));
};

const startOnPhone = async () => {
  const app = await openSyncedApp(addClaude());
  await button('연동').click();
  await button(/^문서/).click();
  await button('폰에서 연결').click();
  await expect.element(page.getByText(/so\*\*\*@example.com/)).toBeVisible();
  return app;
};

describe('폰에서 연결하기', () => {
  it('누를 때 폰의 브라우저로 열고, 승인하고 돌아오면 다시 누르지 않아도 연결됩니다', async () => {
    const { pc, platform } = await startOnPhone();
    expect(pc.requests).toContainEqual(
      expect.objectContaining({ type: 'connector.connect', method: 'claude-ai', openOn: 'phone' }),
    );
    expect(platform.openLink).not.toHaveBeenCalled();
    await button('승인 화면 열기').click();
    expect(platform.openLink).toHaveBeenCalledExactlyOnceWith(CONNECTOR_LINK);
    setHidden(true);
    pc.isApproved = true;
    setHidden(false);
    await expect.element(button('연결 시험')).toBeVisible();
  });

  it('PC의 계정에 없으면 이유를 알리고, 다시 열거나 PC에서 연결할 수 있습니다', async () => {
    const { pc } = await startOnPhone();
    await button('승인 화면 열기').click();
    await button('다시 확인').click();
    await expect.element(page.getByText(/찾지 못했어요/)).toBeVisible();
    await expect.element(page.getByText(/다른 계정에 연결했다면/)).toBeVisible();
    await expect.element(button('승인 화면 다시 열기')).toBeVisible();
    await button('PC에서 연결').click();
    await expect.element(page.getByText(/PC의 브라우저에 승인 화면/)).toBeVisible();
    expect(pc.requests.at(-1)).toMatchObject({ method: 'claude-ai', openOn: 'pc' });
  });

  it('폰에서 할 수 없는 방식은 PC에서 한다고 알립니다', async () => {
    await openSyncedApp(addClaude());
    await button('연동').click();
    await button(/^문서/).click();
    await expect.element(button('PC에서 직접 로그인')).toBeVisible();
  });
});

const addDirect = (phoneSignIn: string) => {
  const pc = createPc();
  const method = { description: '', ready: true, active: false };
  pc.connectors.push({
    id: 'code',
    name: '저장소',
    status: 'disconnected',
    recommended: true,
    methods: [
      { id: 'remote-mcp', name: '직접 로그인', openOn: ['pc'], phoneSignIn, ...method },
      { id: 'claude-ai', name: 'claude.ai', openOn: ['pc', 'phone'], ...method },
    ],
  });
  return pc;
};
const openDirect = async (
  phoneSignIn: string,
  options: Parameters<typeof openSyncedApp>[1] = {},
) => {
  const app = await openSyncedApp(addDirect(phoneSignIn), options);
  await button('연동').click();
  await button(/^저장소/).click();
  return app;
};
const finished = (pc: FakePc) => pc.requests.filter(({ type }) => type === 'connector.finish');

describe('폰에서 직접 로그인하기', () => {
  it('앱으로 돌아온 답을 한 번만 PC에 보냅니다', async () => {
    const { pc, openLogin, returnFromLogin } = await openDirect('redirect');
    await expect.element(button('claude.ai로 연결')).toBeVisible();
    await button('폰에서 연결').click();
    await button('승인 화면 열기').click();
    expect(openLogin).toHaveBeenCalledExactlyOnceWith(LOGIN_LINK);

    returnFromLogin({ state: 'not-mine', code: 'stolen' });
    returnFromLogin({ state: LOGIN_STATE, code: 'real' });
    returnFromLogin({ state: LOGIN_STATE, code: 'again' });
    await expect.element(button('연결 시험')).toBeVisible();
    expect(finished(pc)).toMatchObject([
      { connectorId: 'code', answer: { state: LOGIN_STATE, code: 'real' } },
    ]);
  });

  it('로그인하는 중에 PC를 바꿔도 시작한 PC로만 보냅니다', async () => {
    const other = new FakePc();
    const { pc, session, returnFromLogin } = await openDirect('redirect', { others: [other] });
    await button('폰에서 연결').click();
    await button('승인 화면 열기').click();
    session.select(other.id);
    returnFromLogin({ state: LOGIN_STATE, code: 'real' });
    await expect.poll(() => finished(pc)).toHaveLength(1);
    expect(finished(other)).toEqual([]);
  });

  it('이 앱이 시작하지 않은 로그인의 답은 보내지 않고 알립니다', async () => {
    const { pc, returnFromLogin } = await openDirect('redirect');
    returnFromLogin({ state: LOGIN_STATE, code: 'stolen' });
    await expect.element(page.getByText(/시작한 로그인이 아니에요/).first()).toBeVisible();
    expect(finished(pc)).toEqual([]);
  });

  it('답을 받을 수 없는 아이폰에서는 직접 로그인을 PC에서 합니다', async () => {
    await openDirect('redirect', { receivesLogins: false });
    await expect.element(button('폰에서 연결')).toBeVisible();
    await button('PC에서 직접 로그인').click();
    await expect.element(page.getByText(/PC의 브라우저에 승인 화면/)).toBeVisible();
  });

  it('코드로 로그인하는 서비스는 아이폰에서도 코드를 보여 주고 복사합니다', async () => {
    const { pc, platform } = await openDirect('code', { receivesLogins: false });
    await button('폰에서 연결').click();
    await expect.element(page.getByText(LOGIN_CODE)).toBeVisible();
    await button('로그인 코드 복사').click();
    expect(platform.copyText).toHaveBeenCalledExactlyOnceWith(LOGIN_CODE);
    await button('승인 화면 열기').click();
    expect(platform.openLink).toHaveBeenCalledExactlyOnceWith(LOGIN_LINK);
    await expect.element(button('다시 확인')).not.toBeInTheDocument();
    pc.changeConnector('code', { connecting: false, status: 'connected', approval: undefined });
    await expect.element(button('연결 시험')).toBeVisible();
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
