import { type LocalStore, SyncClient } from '@tethercat/client';
import { createMemoryLocalStore, createMemoryVault } from '@tethercat/client/testing';
import { ToastProvider, TooltipProvider } from '@tethercat/ui';
import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, vi } from 'vitest';
import { page } from 'vitest/browser';
import { Home } from '../src/app/home.js';
import { PlatformContext } from '../src/lib/platform-context.js';
import type { Platform } from '../src/platform/index.js';
import { FakePc } from './fake-pc.js';
import '../src/app/app.css';

let root: Root | undefined;
let container: HTMLElement | undefined;

/** 앱을 끕니다. 폰의 저장소는 남습니다. */
export function closeApp(): void {
  root?.unmount();
  container?.remove();
  root = undefined;
}

afterEach(async () => {
  closeApp();
  localStorage.clear();
  await page.viewport(360, 740);
});

export interface TestApp {
  pc: FakePc;
  client: SyncClient;
  store: LocalStore;
  platform: Platform &
    Record<'openLink' | 'copyText' | 'saveFile' | 'shareFile', ReturnType<typeof vi.fn>>;
}

/** 실제 앱처럼 저장된 내용을 읽은 뒤 방 목록을 그립니다. PC와는 `pc.connect()`를 불러야 이어집니다. */
export async function openApp({
  pc = new FakePc(),
  store = createMemoryLocalStore(),
  secretInput = 'always',
}: {
  pc?: FakePc;
  store?: LocalStore;
  secretInput?: Platform['secretInput'];
} = {}): Promise<TestApp> {
  closeApp();
  const client = new SyncClient({
    store,
    openLink: pc.openLink,
    onRevoked: () => {},
    log: () => {},
  });
  await client.start();
  const platform = {
    scanQr: async () => ({ status: 'unavailable' }) as const,
    vault: createMemoryVault(),
    openStore: async () => store,
    deviceName: async () => '내 폰',
    openLink: vi.fn<(url: string) => void>(),
    copyText: vi.fn<(text: string) => Promise<boolean>>(async () => true),
    saveFile: vi.fn<NonNullable<Platform['saveFile']>>(async () => true),
    shareFile: vi.fn<Platform['shareFile']>(async () => {}),
    keepsScrollPosition: !navigator.vendor.startsWith('Apple'),
    secretInput,
    setBusy: vi.fn<Platform['setBusy']>(),
    applyTheme: () => {},
    onNetworkChange: () => () => {},
    onResume: () => () => {},
    onBack: () => () => {},
  };
  container = document.createElement('div');
  container.id = 'root';
  document.body.append(container);
  root = createRoot(container);
  root.render(
    <StrictMode>
      <PlatformContext value={platform}>
        <TooltipProvider>
          <ToastProvider label="알림" regionLabel="알림 목록" closeLabel="알림 닫기">
            <Home client={client} pcName="내 PC" onUnpair={() => {}} />
          </ToastProvider>
        </TooltipProvider>
      </PlatformContext>
    </StrictMode>,
  );
  return { pc, client, store, platform };
}

/** 이전에 한 번 동기화한 폰입니다. */
export async function openSyncedApp(pc: FakePc): Promise<TestApp> {
  const app = await openApp({ pc });
  pc.connect();
  await page.getByRole('list').first().or(page.getByText('아직 대화가 없어요')).findElement();
  return app;
}
