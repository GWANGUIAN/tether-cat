import { mkdirSync } from 'node:fs';
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { useTestApp } from '../test-app.js';
import { startRenderer, type TestWindow } from './open-window.js';

type Renderer = Awaited<ReturnType<typeof startRenderer>>;

/** 시험용 앱을 화면으로 다룹니다. */
export function useTestWindow() {
  const { inRoot, startWithPhone } = useTestApp();
  let renderer: Promise<Renderer>;
  // 앱보다 먼저 켜야 합니다. 앱의 시험은 Chromium이 쓰는 환경 변수를 바꿉니다.
  beforeAll(() => {
    renderer = startRenderer();
    return renderer;
  }, 60_000);
  afterAll(async () => (await renderer).stop());

  /** 최초 설정을 마치고 `문서` 폴더를 등록한 앱입니다. */
  const start = async () => {
    const started = await startWithPhone();
    const { app } = started;
    await app.invoke('loginClaude', { mode: 'browser' });
    await vi.waitFor(async () => expect((await app.state()).onboarding).toBe('workspace'));
    for (const step of ['workspace', 'phone']) await app.invoke('finishOnboardingStep', { step });
    const folder = inRoot('문서');
    mkdirSync(folder, { recursive: true });
    app.picked.path = folder;
    await app.invoke('addWorkspace');
    const open = async (options?: Parameters<Renderer['open']>[1]) =>
      (await renderer).open(app, options);
    return { ...started, folder, open };
  };
  return { start, inRoot };
}

export const messageInput = (page: TestWindow) =>
  page.getByRole('textbox', { name: '메시지', exact: true });
export const sendText = async (page: TestWindow, text: string) => {
  await messageInput(page).fill(text);
  await messageInput(page).press('Enter');
};
export const roomList = (page: TestWindow) => page.getByRole('navigation', { name: '채팅' });
export const waitForText = (page: TestWindow, text: string) =>
  page.getByRole('main').getByText(text, { exact: true }).first().waitFor();
