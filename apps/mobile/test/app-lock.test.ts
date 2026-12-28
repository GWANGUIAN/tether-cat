import { createId } from '@tethercat/link';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { openRoom } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openApp, openSyncedApp } from './render-app.js';

const button = (name: string) => page.getByRole('button', { name });
const lockSwitch = () => page.getByRole('switch', { name: '앱 잠금' });

/** 본인인지 묻는 창의 답을 시험에서 정합니다. */
const createLock = (answer: boolean) => {
  const verify = vi.fn<() => Promise<boolean>>(async () => answer);
  return {
    kind: 'device' as const,
    isAvailable: async () => true,
    prepare: verify,
    verify,
    reset: () => {},
    canAskWithoutTap: true,
  };
};

function setHidden(hidden: boolean): void {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('앱 잠금', () => {
  it('켜려면 본인을 확인해야 합니다', async () => {
    const lock = createLock(false);
    await openSyncedApp(new FakePc(), { lock });
    await button('설정').click();
    await lockSwitch().click();
    await expect.element(page.getByText(/확인하지 못해 바꾸지 않았습니다/)).toBeVisible();
    await expect.element(lockSwitch()).not.toBeChecked();
    lock.verify.mockResolvedValue(true);
    await lockSwitch().click();
    await expect.element(lockSwitch()).toBeChecked();
  });

  it('잠겨 있으면 알림이나 공유로 들어와도 대화를 보여 주지 않고, 풀면 이어 갑니다', async () => {
    localStorage.setItem('app-lock', 'on');
    const pc = new FakePc();
    const roomId = pc.addRoom({ title: '비밀 여행', count: 4 });
    const runId = pc.startRun(roomId);
    pc.finishRun(roomId, runId);
    pc.refs.set(runId, roomId);
    const lock = createLock(false);
    const { phone } = await openApp({ pc, lock });
    pc.connect();
    phone.tap(runId);
    await expect.element(page.getByText('확인하지 못했습니다. 다시 해 주세요.')).toBeVisible();
    phone.share('공유한 비밀');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(document.body.textContent).not.toMatch(/여행|질문|답변|공유한/);
    expect(pc.viewing).toBeUndefined();
    phone.tap(runId);
    lock.verify.mockResolvedValue(true);
    await button('잠금 풀기').click();
    await expect.element(page.getByText('질문 3')).toBeVisible();
  });

  it('잠깐 나갔다 오면 그대로 두고, 오래 나가 있으면 잠근 뒤 보던 방으로 돌아옵니다', async () => {
    localStorage.setItem('app-lock', 'on');
    const now = vi.spyOn(Date, 'now');
    const pc = new FakePc();
    pc.addRoom({ title: '여행', count: 4 });
    const lock = createLock(true);
    await openApp({ pc, lock });
    pc.connect();
    await openRoom('여행');
    expect(lock.verify).toHaveBeenCalledTimes(1);
    const start = performance.timeOrigin + performance.now();
    now.mockReturnValue(start);
    setHidden(true);
    await expect.poll(() => document.querySelector('.fixed.inset-0.z-70')).not.toBeNull();
    now.mockReturnValue(start + 10_000);
    setHidden(false);
    await expect.poll(() => document.querySelector('.fixed.inset-0.z-70')).toBeNull();
    expect(lock.verify).toHaveBeenCalledTimes(1);
    lock.verify.mockResolvedValue(false);
    setHidden(true);
    now.mockReturnValue(start + 60_000);
    setHidden(false);
    await expect.element(page.getByText('확인하지 못했습니다. 다시 해 주세요.')).toBeVisible();
    await expect.element(page.getByText('질문 3')).not.toBeInTheDocument();
    lock.verify.mockResolvedValue(true);
    await button('잠금 풀기').click();
    await expect.element(page.getByText('질문 3')).toBeVisible();
  });

  it('앱 잠금을 켰으면 내 정보를 열 때 다시 확인합니다', async () => {
    localStorage.setItem('app-lock', 'on');
    const pc = new FakePc();
    pc.myInfo = { ...pc.myInfo, values: { name: '홍길동' } };
    const lock = createLock(true);
    await openSyncedApp(pc, { lock });
    await button('설정').click();
    lock.verify.mockResolvedValue(false);
    await button('내 정보').click();
    await expect.element(page.getByText(/확인하지 못해 열지 않았습니다/)).toBeVisible();
    expect(pc.requests.some(({ type }) => type === 'my_info.read')).toBe(false);
    lock.verify.mockResolvedValue(true);
    await button('내 정보').click();
    await expect.element(page.getByText('홍길동')).toBeVisible();
  });

  it('확인할 방법이 없으면 연결을 지우고 다시 시작할 수 있습니다', async () => {
    localStorage.setItem('app-lock', 'on');
    const pc = new FakePc();
    pc.refs.set(createId(), pc.addRoom());
    const { session } = await openApp({ pc, lock: createLock(false) });
    await button('잠금을 풀 수 없나요?').click();
    await button('지우기').click();
    await expect.poll(() => session.state.get().status).toBe('unpaired');
    expect(localStorage.getItem('app-lock')).toBeNull();
  });
});
