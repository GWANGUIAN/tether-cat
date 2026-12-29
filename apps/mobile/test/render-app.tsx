import { encodePairingRecord, type LocalStore, type SyncClient } from '@tethercat/client';
import { createMemoryLocalStore, createMemoryVault } from '@tethercat/client/testing';
import { createId } from '@tethercat/link';
import { ToastProvider, TooltipProvider } from '@tethercat/ui';
import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, vi } from 'vitest';
import { page } from 'vitest/browser';
import { App } from '../src/app/app.js';
import { Session } from '../src/app/session.js';
import { PlatformContext } from '../src/lib/platform-context.js';
import type {
  DeviceLock,
  Dictation,
  NotificationPermission,
  Platform,
  Updater,
} from '../src/platform/index.js';
import { FakeNotifications } from './fake-notifications.js';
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
  session: Session;
  phone: FakeNotifications;
  platform: Platform &
    Record<'openLink' | 'copyText' | 'saveFile' | 'shareFile', ReturnType<typeof vi.fn>>;
}

export interface OpenAppOptions {
  pc?: FakePc;
  store?: LocalStore;
  secretInput?: Platform['secretInput'];
  permission?: NotificationPermission;
  lock?: DeviceLock;
  dictation?: Dictation;
  updater?: Updater;
}

const key = new Uint8Array(32);
const keys = { publicKey: key, secretKey: key };
/** 암호화하지 않는 `FakePc`와 이어지므로 키는 쓰지 않습니다. */
const record = {
  relayUrl: 'https://relay.test',
  identity: { deviceId: createId(), name: '내 폰', linkKeys: keys, signingKeys: keys },
  pc: { deviceId: createId(), name: '내 PC', linkPublicKey: key },
};

const noLock: DeviceLock = {
  kind: 'device',
  isAvailable: async () => false,
  prepare: async () => false,
  verify: async () => false,
  reset: () => {},
  canAskWithoutTap: true,
};

/** 실제 앱처럼 저장된 내용을 읽은 뒤 방 목록을 그립니다. PC와는 `pc.connect()`를 불러야 이어집니다. */
export async function openApp({
  pc = new FakePc(),
  store = createMemoryLocalStore(),
  secretInput = 'always',
  permission = 'unavailable',
  lock = noLock,
  dictation,
  updater,
}: OpenAppOptions = {}): Promise<TestApp> {
  closeApp();
  const notifications = new FakeNotifications();
  const vault = createMemoryVault();
  await vault.write(encodePairingRecord(record));
  const platform = {
    scanQr: async () => ({ status: 'unavailable' }) as const,
    vault,
    openStore: async () => store,
    deviceName: async () => '내 폰',
    openLink: vi.fn<(url: string) => void>(),
    copyText: vi.fn<(text: string) => Promise<boolean>>(async () => true),
    saveFile: vi.fn<NonNullable<Platform['saveFile']>>(async () => true),
    shareFile: vi.fn<Platform['shareFile']>(async () => {}),
    keepsScrollPosition: !navigator.vendor.startsWith('Apple'),
    secretInput,
    notifications,
    lock,
    onShare: notifications.onShare,
    ...(dictation && { dictation }),
    ...(updater && { updater }),
    setBusy: vi.fn<Platform['setBusy']>(),
    applyTheme: () => {},
    onNetworkChange: () => () => {},
    onResume: () => () => {},
    onBack: () => () => {},
  };
  notifications.permission = permission;
  const session = await Session.open(platform, (_, events) => pc.openLink(events));
  const state = session.state.get();
  if (state.status !== 'paired') throw new Error('연결 정보를 읽지 못했습니다.');
  container = document.createElement('div');
  container.id = 'root';
  document.body.append(container);
  root = createRoot(container);
  root.render(
    <StrictMode>
      <PlatformContext value={platform}>
        <TooltipProvider>
          <ToastProvider label="알림" regionLabel="알림 목록" closeLabel="알림 닫기">
            <App session={session} />
          </ToastProvider>
        </TooltipProvider>
      </PlatformContext>
    </StrictMode>,
  );
  return { pc, client: state.client, store, platform, session, phone: notifications };
}

/** 이전에 한 번 동기화한 폰입니다. */
export async function openSyncedApp(
  pc: FakePc,
  options: Omit<OpenAppOptions, 'pc'> = {},
): Promise<TestApp> {
  const app = await openApp({ pc, ...options });
  pc.connect();
  await page.getByRole('list').first().or(page.getByText('아직 대화가 없어요')).findElement();
  return app;
}
