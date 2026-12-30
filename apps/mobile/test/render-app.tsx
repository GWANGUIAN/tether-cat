import {
  encodePairingBook,
  FIRST_STORE,
  type LocalStore,
  type PairingRecord,
  type SyncClient,
} from '@tethercat/client';
import { createMemoryLocalStore, createMemoryVault } from '@tethercat/client/testing';
import { createId } from '@tethercat/link';
import type { ConnectorLoginAnswer } from '@tethercat/protocol';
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
  PhoneStores,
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
  /** 폰에 있는 대화 저장소입니다. */
  stores: Map<string, LocalStore>;
  session: Session;
  phone: FakeNotifications;
  /** 앱으로 돌아올 수 있는 브라우저로 엽니다. */
  openLogin: ReturnType<typeof vi.fn>;
  /** 브라우저에서 로그인하고 앱으로 돌아옵니다. */
  returnFromLogin: (answer: ConnectorLoginAnswer) => void;
  platform: Platform &
    Record<'openLink' | 'copyText' | 'saveFile' | 'shareFile', ReturnType<typeof vi.fn>>;
}

export interface OpenAppOptions {
  pc?: FakePc;
  /** 함께 연결한 다른 PC입니다. `pc`를 고른 채로 시작합니다. */
  others?: readonly FakePc[];
  /** 연결하지 않았지만 이 폰이 찾을 수 있는 PC입니다. */
  nearby?: readonly FakePc[];
  /** 저장돼 있던 연결 정보입니다. 없으면 `pc`와 `others`를 연결한 상태로 만듭니다. */
  vault?: Platform['vault'];
  stores?: Map<string, LocalStore>;
  store?: LocalStore;
  secretInput?: Platform['secretInput'];
  permission?: NotificationPermission;
  lock?: DeviceLock;
  dictation?: Dictation;
  updater?: Updater;
  /** `false`면 브라우저의 답을 받을 수 없는 아이폰 웹 앱입니다. */
  receivesLogins?: boolean;
}

const key = new Uint8Array(32);
const keys = { publicKey: key, secretKey: key };
/** 암호화하지 않는 `FakePc`와 이어지므로 키는 쓰지 않습니다. */
export const recordFor = (pc: FakePc): PairingRecord => ({
  relayUrl: 'https://relay.test',
  identity: { deviceId: createId(), name: '내 폰', linkKeys: keys, signingKeys: keys },
  pc: { deviceId: pc.id, name: pc.name, linkPublicKey: key },
});

/** 한 대만 연결하던 때의 PC가 첫 번째이고, 나머지는 나중에 더한 PC입니다. */
export const bookFor = (pcs: readonly FakePc[], selected = pcs[0]?.id ?? ''): string =>
  encodePairingBook({
    pcs: pcs.map((pc, i) => ({
      ...recordFor(pc),
      store: i === 0 ? FIRST_STORE : `${FIRST_STORE}-${pc.id}`,
    })),
    selected,
  });

const createStores = (saved: Map<string, LocalStore>): PhoneStores => ({
  open: async (name) => {
    const store = saved.get(name) ?? createMemoryLocalStore();
    saved.set(name, store);
    return store;
  },
  delete: async (name) => void saved.delete(name),
  list: async () => [...saved.keys()],
});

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
  others = [],
  nearby = [],
  store = createMemoryLocalStore(),
  stores = new Map([[FIRST_STORE, store]]),
  vault,
  secretInput = 'always',
  permission = 'unavailable',
  lock = noLock,
  dictation,
  updater,
  receivesLogins = true,
}: OpenAppOptions = {}): Promise<TestApp> {
  closeApp();
  const notifications = new FakeNotifications();
  const pcs = [pc, ...others];
  const savedVault = vault ?? createMemoryVault();
  if (!vault) await savedVault.write(bookFor(pcs));
  const openLogin = vi.fn<(url: string) => void>();
  const loginListeners = new Set<TestApp['returnFromLogin']>();
  const platform = {
    scanQr: async () => ({ status: 'unavailable' }) as const,
    vault: savedVault,
    stores: createStores(stores),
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
    ...(receivesLogins && {
      login: {
        open: openLogin,
        onReturn: (listener: TestApp['returnFromLogin']) => {
          loginListeners.add(listener);
          return () => loginListeners.delete(listener);
        },
      },
    }),
    setBusy: vi.fn<Platform['setBusy']>(),
    applyTheme: () => {},
    onNetworkChange: () => () => {},
    onResume: () => () => {},
    onBack: () => () => {},
  };
  notifications.permission = permission;
  const session = await Session.open(platform, (record, events) => {
    const found = [...pcs, ...nearby].find(({ id }) => id === record.pc.deviceId);
    if (!found) throw new Error('없는 PC입니다.');
    return found.openLink(events);
  });
  const state = session.state.get();
  if (state.status !== 'paired') throw new Error('연결 정보를 읽지 못했습니다.');
  // 고르지 않은 PC는 화면을 그린 뒤에 연결을 엽니다.
  await vi.waitUntil(() => pcs.every(({ isOpened }) => isOpened));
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
  return {
    pc,
    client: state.current.client,
    store,
    stores,
    platform,
    session,
    phone: notifications,
    openLogin,
    returnFromLogin: (answer) => {
      for (const listener of loginListeners) listener(answer);
    },
  };
}

/** 이전에 한 번 동기화한 폰입니다. */
export async function openSyncedApp(
  pc: FakePc,
  options: Omit<OpenAppOptions, 'pc'> = {},
): Promise<TestApp> {
  const app = await openApp({ pc, ...options });
  for (const connected of [pc, ...(options.others ?? [])]) connected.connect();
  await page.getByRole('list').first().or(page.getByText('아직 대화가 없어요')).findElement();
  return app;
}
