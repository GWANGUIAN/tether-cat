import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { currentLanguage } from '@tethercat/protocol';
import { type Browser, chromium, type Page } from 'playwright-core';
import { build, preview, type PreviewServer } from 'vite';
import { rendererConfig } from '../../scripts/vite-config.ts';
import type { AppState, Destination } from '../../src/shared/app-state.js';
import { ipcMethods } from '../../src/shared/ipc-channels.js';
import type { IpcMethod, IpcResult } from '../../src/shared/ipc-contract.js';
import type { PageApp } from '../open-page.js';

interface WindowApp extends PageApp {
  chat: PageApp['chat'] & { reset: () => void };
  invoke: (method: IpcMethod, input?: unknown) => Promise<IpcResult>;
  /** 앱이 화면에 보내는 상태를 받습니다. */
  statePage: { receive: ((state: AppState) => void) | undefined };
}

const isMethod = (name: string): name is IpcMethod => ipcMethods.some((method) => method === name);

/**
 * 빌드한 화면을 Chromium에 띄우고 `preload` 대신 시험용 앱에 잇습니다. 창과 트레이처럼 Electron이 하는
 * 일은 `check-app.ts`가 확인합니다.
 */
export async function startRenderer() {
  const outDir = mkdtempSync(join(tmpdir(), 'tethercat-renderer-'));
  const config = { ...rendererConfig, build: { ...rendererConfig.build, outDir } };
  await build(config);
  const server: PreviewServer = await preview({
    ...config,
    preview: { host: '127.0.0.1', port: 0 },
  });
  const browser: Browser = await chromium.launch();
  const address = server.httpServer.address();
  if (!isAddress(address)) throw new Error('화면을 띄우지 못했습니다.');
  const url = `http://127.0.0.1:${String(address.port)}`;

  return {
    open: async (
      app: WindowApp,
      { width = 1200, height = 800, dark = false, scale = 1, locale = 'en-US' } = {},
    ) => {
      const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: scale,
        locale,
        colorScheme: dark ? 'dark' : 'light',
        permissions: ['clipboard-read', 'clipboard-write'],
      });
      const page = await context.newPage();
      // 다른 화면 테스트와 함께 도는 느린 CI에서는 한 번 누르는 데도 몇 초가 걸립니다.
      page.setDefaultTimeout(15_000);
      /** 화면을 닫거나 새로 고치는 동안 온 메시지는 버립니다. */
      const emit = (channel: string, value: unknown) =>
        void page
          .evaluate(([name, item]) => window.emitTest?.(name, item), [channel, value] as const)
          .catch(() => {});
      await page.exposeFunction('invokeTest', (method: string, input: unknown) => {
        if (!isMethod(method)) throw new Error(`없는 요청입니다: ${method}`);
        return app.invoke(method, input ?? undefined);
      });
      await page.exposeFunction('sendTest', (bytes: number[]) =>
        app.chat.receive(Uint8Array.from(bytes)),
      );
      await page.addInitScript(installApi, [...ipcMethods]);
      app.chatPage.receive = (bytes) => emit('chat', [...bytes]);
      app.statePage.receive = (state) => emit('state', state);
      // 화면을 불러올 때마다 `MainWindow`가 하는 일입니다.
      page.on('request', (request) => {
        if (request.isNavigationRequest()) app.chat.reset();
      });
      await page.goto(`${url}/?lang=${currentLanguage()}`);
      return Object.assign(page, {
        go: (destination: Destination) => emit('navigate', destination),
      });
    },
    stop: async () => {
      await browser.close();
      await server.close();
      rmSync(outDir, { recursive: true, force: true });
    },
  };
}

export type TestWindow = Page & { go: (destination: Destination) => void };

const isAddress = (value: string | AddressInfo | null): value is AddressInfo =>
  typeof value === 'object' && value !== null;

/** 화면 안에서 실행됩니다. `preload.ts`와 같은 모양입니다. */
function installApi(methods: string[]): void {
  const listeners = new Map<string, Set<(value: unknown) => void>>();
  const listenTo = (channel: string) => (listener: (value: unknown) => void) => {
    const set = listeners.get(channel) ?? new Set();
    listeners.set(channel, set.add(listener));
    return () => set.delete(listener);
  };
  window.emitTest = (channel, value) => {
    const item = channel === 'chat' && Array.isArray(value) ? Uint8Array.from(value) : value;
    for (const listener of listeners.get(channel) ?? []) listener(item);
  };
  Reflect.set(window, 'tethercat', {
    ...Object.fromEntries(
      methods.map((method) => [method, (input: unknown) => window.invokeTest(method, input)]),
    ),
    onState: listenTo('state'),
    onNavigate: listenTo('navigate'),
    sendChat: (bytes: Uint8Array) => void window.sendTest([...bytes]),
    onChat: listenTo('chat'),
  });
}
