import { decodePairingBook } from '@tethercat/client';
import { createMemoryLocalStore, createMemoryVault } from '@tethercat/client/testing';
import { createId } from '@tethercat/link';
import { createAppError } from '@tethercat/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { z } from 'zod';
import { input, openRoom, send } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { bookFor, openApp, openSyncedApp, recordFor } from './render-app.js';

const button = (name: string | RegExp) => page.getByRole('button', { name });
const sheet = (name: string) => page.getByRole('dialog', { name });
const switcher = () => button(/PC 바꾸기/);
const back = () => button('뒤로').click();

async function switchTo(name: string): Promise<void> {
  await switcher().click();
  await sheet('PC 선택').getByRole('button', { name }).click();
  await expect.element(switcher()).toHaveAccessibleName(new RegExp(`^${name}`));
}

/** 방이 하나씩 있는 두 PC입니다. */
function twoPcs() {
  const home = new FakePc('집 PC');
  const macbook = new FakePc('맥북');
  return {
    home,
    macbook,
    homeRoom: home.addRoom({ title: '여행 사진', count: 2 }),
    macbookRoom: macbook.addRoom({ title: '회의록', count: 2 }),
  };
}

function addApproval(pc: FakePc, roomId: string) {
  const runId = pc.startRun(roomId);
  const requestId = createId();
  pc.add(roomId, {
    type: 'approval.requested',
    runId,
    requestId,
    risk: 'command',
    title: '명령 실행',
    preview: { facts: [], body: 'echo 1' },
    expiresAt: Date.now() + 600_000,
  });
  pc.refs.set(requestId, roomId);
  return requestId;
}

const askLogin = (pc: FakePc, roomId: string) =>
  pc.add(roomId, {
    type: 'secret.requested',
    runId: pc.startRun(roomId),
    requestId: createId(),
    host: 'practice.example.com',
    reason: '로그인해야 해요',
    fields: [{ name: 'field1', label: '비밀번호', kind: 'password' }],
    expiresAt: Date.now() + 600_000,
  });

const typesOf = (pc: FakePc) => pc.requests.map(({ type }) => type);

afterEach(() => vi.restoreAllMocks());

describe('PC 바꾸기', () => {
  it('한 대면 버튼이 없고, 두 대부터 이름을 눌러 바꿉니다', async () => {
    const { home, macbook } = twoPcs();
    await openSyncedApp(home);
    await expect.element(button('여행 사진')).toBeVisible();
    await expect.element(switcher()).not.toBeInTheDocument();
    await openSyncedApp(home, { others: [macbook] });
    await switchTo('맥북');
    await expect.element(button('회의록')).toBeVisible();
    await expect.element(button('여행 사진')).not.toBeInTheDocument();
    await expect.element(switcher()).toHaveFocus();
  });

  it('보던 탭을 유지하고, 앱을 다시 열면 마지막 PC로 시작합니다', async () => {
    const { home, macbook } = twoPcs();
    const vault = createMemoryVault();
    await vault.write(bookFor([home, macbook]));
    const { stores } = await openSyncedApp(home, { others: [macbook], vault });
    await button('설정').click();
    await switchTo('맥북');
    await expect.element(page.getByRole('heading', { name: '맥북' })).toBeVisible();
    await expect
      .poll(async () => decodePairingBook((await vault.read()) ?? '')?.selected)
      .toBe(macbook.id);
    // 아직 이어지지 않아도 저장된 목록이 바로 보입니다.
    await openApp({ pc: home, others: [macbook], vault, stores });
    await expect.element(button('회의록')).toBeVisible();
  });

  it('다른 PC에 확인할 일이 있으면 개수를 보여 줍니다', async () => {
    const { home, macbook, macbookRoom } = twoPcs();
    const { phone } = await openSyncedApp(home, { others: [macbook] });
    macbook.wait(macbookRoom, 2);
    await expect.element(button(/다른 PC에 확인할 일 2개/)).toBeVisible();
    expect(phone.badge).toBe(2);
    home.wait(createId(), 1);
    await expect.poll(() => phone.badge).toBe(3);
  });

  it('한 PC가 꺼지거나 버전이 달라도 다른 PC는 그대로 씁니다', async () => {
    const { home, macbook } = twoPcs();
    const { session } = await openSyncedApp(home, { others: [macbook] });
    macbook.fail(createAppError('VERSION_MISMATCH', 'PC 앱을 업데이트해 주세요.'));
    await switcher().click();
    await expect.element(sheet('PC 선택').getByText('업데이트 필요')).toBeVisible();
    await sheet('PC 선택').getByRole('button', { name: '닫기' }).click();
    await openRoom('여행 사진');
    await send('이어서 해 줘');
    await expect.poll(() => home.sent()).toEqual(['이어서 해 줘']);
    expect(session.state.get().status).toBe('paired');
  });
});

describe('다른 PC로 보내지 않기', () => {
  it('바꾼 뒤에 보낸 메시지는 새 PC로만 가고, 이전 PC에는 방을 그만 본다고 알립니다', async () => {
    const { home, macbook, homeRoom, macbookRoom } = twoPcs();
    const { session } = await openSyncedApp(home, { others: [macbook] });
    await openRoom('여행 사진');
    await expect.poll(() => home.viewing).toBe(homeRoom);
    session.select(macbook.id);
    await expect.poll(() => home.viewing).toBeUndefined();
    await openRoom('회의록');
    await expect.element(page.getByRole('main').getByText('맥북')).toBeVisible();
    await expect.poll(() => macbook.viewing).toBe(macbookRoom);
    await send('요약해 줘');
    await expect.poll(() => macbook.sent()).toEqual(['요약해 줘']);
    expect(home.sent()).toEqual([]);
  });

  it('끊긴 PC에 남긴 메시지는 그 PC가 다시 이어졌을 때 그 PC로만 갑니다', async () => {
    const { home, macbook } = twoPcs();
    const { session } = await openSyncedApp(home, { others: [macbook] });
    home.disconnect();
    await openRoom('여행 사진');
    await send('사진 정리해 줘');
    session.select(macbook.id);
    await openRoom('회의록');
    await send('요약해 줘');
    await expect.poll(() => macbook.sent()).toEqual(['요약해 줘']);
    macbook.disconnect();
    macbook.connect();
    home.connect();
    await expect.poll(() => home.sent()).toEqual(['사진 정리해 줘']);
    expect(macbook.sent()).toEqual(['요약해 줘']);
  });

  it('승인은 다시 연결하는 중에 바꿔도 요청한 PC로만 갑니다', async () => {
    const { home, macbook, homeRoom, macbookRoom } = twoPcs();
    addApproval(home, homeRoom);
    addApproval(macbook, macbookRoom);
    const { session } = await openSyncedApp(home, { others: [macbook] });
    await openRoom('여행 사진');
    await expect.element(button('실행하기')).toBeVisible();
    home.disconnect();
    session.select(macbook.id);
    await openRoom('회의록');
    await button('실행하기').click();
    await expect.poll(() => typesOf(macbook)).toContain('approval.respond');
    home.connect();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(typesOf(home)).not.toContain('approval.respond');
  });

  it('입력하던 로그인 값은 바꾸면 버리고, 새 PC에는 그 PC에서 입력한 값만 보냅니다', async () => {
    const { home, macbook, homeRoom, macbookRoom } = twoPcs();
    askLogin(home, homeRoom);
    askLogin(macbook, macbookRoom);
    const { session } = await openSyncedApp(home, { others: [macbook] });
    const password = page.getByRole('textbox', { name: '비밀번호' });
    await openRoom('여행 사진');
    await password.fill('home-only');
    home.disconnect();
    session.select(macbook.id);
    await openRoom('회의록');
    await expect.element(password).toHaveValue('');
    await password.fill('macbook-only');
    await button('입력하기').click();
    await expect.poll(() => typesOf(macbook)).toContain('secret.respond');
    home.connect();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(typesOf(home)).not.toContain('secret.respond');
    expect(JSON.stringify(macbook.requests)).not.toContain('home-only');
  });

  it('폰에서 연동을 승인하는 중에 바꿔도 시작한 PC에만 묻습니다', async () => {
    const { home, macbook } = twoPcs();
    for (const pc of [home, macbook]) {
      pc.connectors.push({
        id: 'docs',
        name: '문서',
        status: 'disconnected',
        recommended: true,
        methods: [
          {
            id: 'claude-ai',
            name: 'claude.ai',
            description: '',
            ready: true,
            active: false,
            openOn: ['pc', 'phone'],
          },
        ],
      });
    }
    const { platform, session } = await openSyncedApp(home, { others: [macbook] });
    await button('연동').click();
    await button(/^문서/).click();
    await button('폰에서 연결').click();
    await button('승인 화면 열기').click();
    expect(platform.openLink).toHaveBeenCalledOnce();
    session.select(macbook.id);
    home.isApproved = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(typesOf(macbook).filter((type) => type.startsWith('connector.'))).toEqual([]);
    // 돌아오면 시작한 PC에서 이어서 확인합니다.
    session.select(home.id);
    await button(/^문서/).click();
    await expect.element(button('승인 화면 열기')).toBeVisible();
    expect(typesOf(macbook).filter((type) => type.startsWith('connector.'))).toEqual([]);
  });

  it('첨부를 올리는 중에 바꿔도 시작한 PC로만 갑니다', async () => {
    const { home, macbook } = twoPcs();
    const { session } = await openSyncedApp(home, { others: [macbook] });
    const upload = Promise.withResolvers<void>();
    home.beforeChunk = () => upload.promise;
    await openRoom('여행 사진');
    const state = session.state.get();
    if (state.status !== 'paired') throw new Error('연결되지 않았습니다.');
    const roomId = [...home.rooms.keys()][0] ?? '';
    await state.current.attachments.add(roomId, [new File(['표'], '표.txt')]);
    await expect.element(page.getByText('표.txt')).toBeVisible();
    await send('이 파일 봐 줘');
    session.select(macbook.id);
    upload.resolve();
    await expect.poll(() => home.sent()).toEqual(['이 파일 봐 줘']);
    expect(typesOf(macbook)).not.toContain('file.write');
    expect(macbook.sent()).toEqual([]);
  });

  it('쓰던 글은 PC마다 따로 남고, 방을 여는 중에 바꾸면 새 PC의 목록에 있습니다', async () => {
    const { home, macbook } = twoPcs();
    const { session } = await openSyncedApp(home, { others: [macbook] });
    await button('새 채팅').click();
    await expect.element(page.getByText('폰에서 적으면 ‘집 PC’에서 작업합니다.')).toBeVisible();
    await userEvent.fill(input(), '집에서 쓰던 글');
    await back();
    await switchTo('맥북');
    await button('새 채팅').click();
    await expect.element(input()).toHaveValue('');
    await back();
    await switchTo('집 PC');
    await button('새 채팅').click();
    await expect.element(input()).toHaveValue('집에서 쓰던 글');
    await back();
    await expect.element(button('여행 사진')).toBeVisible();
    const row = button('여행 사진').element();
    if (!(row instanceof HTMLElement)) throw new Error('방이 없습니다.');
    row.click();
    session.select(macbook.id);
    await expect.element(button('회의록')).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await expect.element(button('뒤로')).not.toBeInTheDocument();
  });

  it('다른 PC에서 작업이 이어져도 돌아오면 빠진 내용이 없습니다', async () => {
    const { home, macbook, homeRoom } = twoPcs();
    await openSyncedApp(home, { others: [macbook] });
    await switchTo('맥북');
    for (let i = 0; i < 80; i++) home.answer(homeRoom, `이어진 답변 ${i}`);
    await switchTo('집 PC');
    await openRoom('여행 사진');
    await expect
      .element(page.getByLabelText('대화', { exact: true }).getByText('이어진 답변 79'))
      .toBeVisible();
    await expect
      .element(page.getByLabelText('대화', { exact: true }).getByText('이어진 답변 78'))
      .toBeInTheDocument();
  });
});

describe('알림과 공유', () => {
  it('알림을 누르면 보낸 PC로 바꿔 그 방을 엽니다', async () => {
    const { home, macbook, homeRoom, macbookRoom } = twoPcs();
    const requestId = addApproval(macbook, macbookRoom);
    const { phone } = await openSyncedApp(home, { others: [macbook] });
    await openRoom('여행 사진');
    await expect.poll(() => home.viewing).toBe(homeRoom);
    phone.tap(requestId, macbook.id);
    await expect.element(page.getByRole('article', { name: '명령 실행' })).toBeVisible();
    await expect.poll(() => macbook.viewing).toBe(macbookRoom);
    expect(home.viewing).toBeUndefined();
  });

  it('잠겨 있을 때 다른 PC의 알림을 누르면 잠금을 푼 뒤에 그 PC의 방을 엽니다', async () => {
    localStorage.setItem('app-lock', 'on');
    const { home, macbook, macbookRoom } = twoPcs();
    const requestId = addApproval(macbook, macbookRoom);
    const verify = vi.fn<() => Promise<boolean>>(async () => false);
    const lock = {
      kind: 'device' as const,
      isAvailable: async () => true,
      prepare: verify,
      verify,
      reset: () => {},
      canAskWithoutTap: true,
    };
    const { phone } = await openApp({ pc: home, others: [macbook], lock });
    home.connect();
    macbook.connect();
    phone.tap(requestId, macbook.id);
    await expect.element(page.getByText('확인하지 못했습니다. 다시 해 주세요.')).toBeVisible();
    expect(document.body.textContent).not.toMatch(/회의록|맥북/);
    verify.mockResolvedValue(true);
    await button('잠금 풀기').click();
    await expect.element(page.getByRole('article', { name: '명령 실행' })).toBeVisible();
    expect(macbook.viewing).toBe(macbookRoom);
    expect(home.viewing).toBeUndefined();
  });

  it('PC가 적히지 않은 알림은 PC마다 물어 찾습니다', async () => {
    const { home, macbook, macbookRoom } = twoPcs();
    const requestId = addApproval(macbook, macbookRoom);
    const { phone } = await openApp({ pc: home, others: [macbook] });
    phone.tap(requestId);
    home.connect();
    macbook.connect();
    await expect.element(page.getByRole('article', { name: '명령 실행' })).toBeVisible();
    await back();
    phone.tap(createId());
    await expect.element(page.getByText('이미 지워진 작업입니다.')).toBeVisible();
  });

  it('연결을 지운 PC의 알림은 무시하고, 직접 다른 PC를 고르면 그만 찾습니다', async () => {
    const { home, macbook, macbookRoom } = twoPcs();
    const requestId = addApproval(macbook, macbookRoom);
    const { phone, session } = await openApp({ pc: home, others: [macbook] });
    home.connect();
    phone.tap(requestId, createId());
    expect(session.arrival.get()).toBeUndefined();
    phone.tap(requestId, macbook.id);
    await expect.element(switcher()).toHaveAccessibleName(/^맥북/);
    await switchTo('집 PC');
    macbook.connect();
    await new Promise((resolve) => setTimeout(resolve, 200));
    await expect.element(switcher()).toHaveAccessibleName(/^집 PC/);
  });

  it('끈 방과 푸시 주소는 PC마다 따로 두고, 한 PC를 지워도 다른 PC의 알림은 남습니다', async () => {
    const { home, macbook, macbookRoom } = twoPcs();
    const { stores } = await openSyncedApp(home, { others: [macbook], permission: 'granted' });
    await button('설정').click();
    await button('알림 켜기').click();
    await expect.poll(() => [home.pushTarget, macbook.pushTarget]).not.toContain(undefined);
    await switchTo('맥북');
    await button('채팅').click();
    await openRoom('회의록');
    await button('더 보기').click();
    await button('이 채팅의 알림 끄기').click();
    await expect.poll(() => macbook.notifications?.mutedRoomIds).toEqual([macbookRoom]);
    expect(home.notifications?.mutedRoomIds).toEqual([]);
    await back();
    await switcher().click();
    await button(/PC 관리/).click();
    await page
      .getByRole('list', { name: '등록한 PC' })
      .getByRole('button', { name: '맥북' })
      .last()
      .click();
    await button('이 폰에서 연결 지우기').click();
    await expect.element(page.getByText(/다른 PC의 연결과 대화는 그대로입니다/)).toBeVisible();
    await button('지우기').click();
    await expect.poll(() => macbook.pushTarget).toBeUndefined();
    await expect.poll(() => [...stores.keys()]).toEqual(['tethercat']);
    expect(home.pushTarget).toBeDefined();
    await button('뒤로').click();
    await expect.element(button('여행 사진')).toBeVisible();
    await expect.element(switcher()).not.toBeInTheDocument();
  });

  it('꺼진 중계 서버의 PC를 지우면 푸시 주소를 새로 받아 남은 PC에만 등록합니다', async () => {
    const { home, macbook } = twoPcs();
    const { session, phone } = await openSyncedApp(home, {
      others: [macbook],
      permission: 'granted',
    });
    await button('설정').click();
    await button('알림 켜기').click();
    await expect.poll(() => [home.pushTarget, macbook.pushTarget]).not.toContain(undefined);
    macbook.disconnect();
    await session.remove(macbook.id);
    expect(phone.cleared).toBe(1);
    await expect.poll(() => home.pushTarget).toEqual({ service: 'fcm', token: 'test-token-1' });
  });

  it('공유한 글은 고른 PC의 채팅에 넣습니다', async () => {
    const { home, macbook } = twoPcs();
    const { phone } = await openSyncedApp(home, { others: [macbook] });
    phone.share('이번 주말 날씨');
    await page.getByRole('combobox', { name: 'PC' }).click();
    await page.getByRole('option', { name: '맥북' }).click();
    await sheet('어디에 넣을까요?').getByRole('button', { name: '회의록' }).click();
    await expect.element(input()).toHaveValue('이번 주말 날씨');
    await expect.element(page.getByRole('heading', { name: '회의록' })).toBeVisible();
    expect(home.sent()).toEqual([]);
    expect(macbook.sent()).toEqual([]);
  });
});

describe('PC 이름', () => {
  it('폰에서 바꾸면 PC에 저장되고, PC에서 바꾸면 바로 보이고, 끊긴 뒤에도 남습니다', async () => {
    const { home, macbook } = twoPcs();
    const vault = createMemoryVault();
    await vault.write(bookFor([home, macbook]));
    const { stores } = await openSyncedApp(home, { others: [macbook], vault });
    await button('설정').click();
    await button('집 PC 이름 바꾸기').click();
    await userEvent.fill(page.getByRole('textbox', { name: 'PC 이름' }), '거실 PC');
    await button('저장').click();
    await expect.element(page.getByRole('heading', { name: '거실 PC' })).toBeVisible();
    expect(home.name).toBe('거실 PC');
    expect(macbook.requests).toEqual([]);
    macbook.rename('회사 맥북');
    await expect
      .poll(async () => decodePairingBook((await vault.read()) ?? '')?.pcs.map(({ pc }) => pc.name))
      .toEqual(['거실 PC', '회사 맥북']);
    await openApp({ pc: home, others: [macbook], vault, stores });
    await switcher().click();
    await expect.element(sheet('PC 선택').getByText('회사 맥북')).toBeVisible();
  });

  it('끊겨 있거나 이전 버전의 PC면 이유를 알리고 보내지 않습니다', async () => {
    const pc = new FakePc();
    pc.computerName = undefined;
    await openSyncedApp(pc);
    await button('설정').click();
    await button('내 PC 이름 바꾸기').click();
    await expect.element(page.getByText(/PC 앱을 업데이트하면/)).toBeVisible();
    await expect.element(button('저장')).toBeDisabled();
    pc.disconnect();
    await expect.element(page.getByText('PC와 연결되면 이름을 바꿀 수 있어요.')).toBeVisible();
    expect(typesOf(pc)).not.toContain('pc.rename');
  });
});

describe('추가와 해제', () => {
  it('한 대만 쓰던 폰의 대화를 이어 쓰고, 새 PC를 더해도 그대로 남습니다', async () => {
    const { home, macbook, homeRoom } = twoPcs();
    const vault = createMemoryVault();
    // 이전 버전이 저장한 형식입니다.
    const { pcs } = z
      .object({ pcs: z.array(z.record(z.string(), z.unknown())) })
      .parse(JSON.parse(bookFor([home])));
    await vault.write(JSON.stringify({ ...pcs[0], version: 1, store: undefined }));
    localStorage.setItem(
      'notifications',
      JSON.stringify({
        isEnabled: true,
        attention: true,
        done: false,
        failed: true,
        quietHours: { isEnabled: false, start: 0, end: 0 },
        wasAsked: true,
        mutedRoomIds: [homeRoom],
        wasRegistered: true,
      }),
    );
    const { session, stores } = await openSyncedApp(home, {
      vault,
      nearby: [macbook],
      permission: 'granted',
    });
    await expect
      .poll(() => home.notifications)
      .toMatchObject({ done: false, mutedRoomIds: [homeRoom] });
    await session.add(recordFor(macbook));
    macbook.connect();
    await expect.element(button('회의록')).toBeVisible();
    await expect.poll(() => macbook.notifications).toMatchObject({ done: false, mutedRoomIds: [] });
    expect([...stores.keys()]).toEqual(['tethercat', `tethercat-${macbook.id}`]);
    await switchTo('집 PC');
    await expect.element(button('여행 사진')).toBeVisible();
  });

  it('같은 PC와 다시 연결하면 대화를 그대로 두고 키만 바꿉니다', async () => {
    const { home, macbook } = twoPcs();
    const vault = createMemoryVault();
    await vault.write(bookFor([home, macbook]));
    const { session, stores } = await openSyncedApp(home, { others: [macbook], vault });
    const before = stores.get('tethercat');
    const record = recordFor(home);
    await session.add(record);
    const book = decodePairingBook((await vault.read()) ?? '');
    expect(book?.pcs.map(({ pc }) => pc.deviceId)).toEqual([home.id, macbook.id]);
    expect(book?.pcs[0]?.identity.deviceId).toBe(record.identity.deviceId);
    expect(stores.get('tethercat')).toBe(before);
    await expect.element(button('여행 사진')).toBeVisible();
  });

  it('다섯 대까지만 연결합니다', async () => {
    const pcs = Array.from({ length: 5 }, (_, i) => new FakePc(`PC ${i}`));
    const [first = new FakePc(), ...others] = pcs;
    const { session } = await openSyncedApp(first, { others });
    await switcher().click();
    await expect.element(sheet('PC 선택').getByText(/5대까지 연결할 수 있어요/)).toBeVisible();
    await expect(session.add(recordFor(new FakePc()))).rejects.toThrow('5대까지');
  });

  it('보던 PC가 이 폰을 해제하면 그 대화만 지우고 남은 PC를 보여 줍니다', async () => {
    const { home, macbook } = twoPcs();
    const { stores } = await openSyncedApp(home, { others: [macbook] });
    await openRoom('여행 사진');
    home.revoke();
    await expect.element(page.getByText(/‘집 PC’에서 이 폰의 연결을 해제해/)).toBeVisible();
    await expect.element(button('회의록')).toBeVisible();
    await expect.poll(() => [...stores.keys()]).toEqual([`tethercat-${macbook.id}`]);
  });

  it('지우다 꺼져 남은 대화를 다음에 켤 때 지웁니다', async () => {
    const { home } = twoPcs();
    const stores = new Map([
      ['tethercat', createMemoryLocalStore()],
      [`tethercat-${createId()}`, createMemoryLocalStore()],
    ]);
    await openApp({ pc: home, stores });
    await expect.poll(() => [...stores.keys()]).toEqual(['tethercat']);
  });

  it('다른 PC를 연결하는 화면에서 뒤로 가면 보던 탭으로 돌아갑니다', async () => {
    const { home } = twoPcs();
    await openSyncedApp(home);
    await button('설정').click();
    await button('다른 PC 연결').click();
    await expect.element(page.getByText('다른 PC를 연결해 주세요')).toBeVisible();
    await back();
    await expect.element(page.getByRole('heading', { name: '이 폰' })).toBeVisible();
  });
});
