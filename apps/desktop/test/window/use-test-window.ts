import { mkdirSync } from 'node:fs';
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { useTestApp } from '../test-app.js';
import { tr } from '@tethercat/protocol';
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

  /** 최초 설정을 마치고 폴더를 등록한 앱입니다. */
  const start = async (folderName = '문서') => {
    const started = await startWithPhone();
    const { app } = started;
    await app.invoke('loginClaude', { mode: 'browser' });
    await waitUntil(async () => expect((await app.state()).onboarding).toBe('workspace'));
    for (const step of ['workspace', 'phone']) await app.invoke('finishOnboardingStep', { step });
    const folder = inRoot(folderName);
    mkdirSync(folder, { recursive: true });
    app.picked.path = folder;
    await app.invoke('addWorkspace');
    const open = async (options?: Parameters<Renderer['open']>[1]) =>
      (await renderer).open(app, options);
    return { ...started, folder, open };
  };
  return { start, inRoot };
}

/**
 * `check`가 통과할 때까지 기다립니다. 다른 화면 테스트와 함께 도는 느린 CI에서는 메시지 하나를 보내는 데도
 * `vi.waitFor`의 기본값인 1초를 넘깁니다.
 */
export const waitUntil = <T>(check: () => T | Promise<T>): Promise<T> =>
  vi.waitFor(check, { timeout: 10_000 });

export const messageInput = (page: TestWindow) =>
  page.getByRole('textbox', { name: tr('메시지', 'Message'), exact: true });
export const sendText = async (page: TestWindow, text: string) => {
  await messageInput(page).fill(text);
  await messageInput(page).press('Enter');
};
export const roomList = (page: TestWindow) =>
  page.getByRole('navigation', { name: tr('채팅', 'Chats') });
export const waitForText = (page: TestWindow, text: string) =>
  page.getByRole('main').getByText(text, { exact: true }).first().waitFor();
