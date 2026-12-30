import { randomUUID } from 'node:crypto';
import type { MenuItemConstructorOptions } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import type { AppState } from '../../shared/app-state.js';
import { buildTrayMenu, type TrayActions, trayStatus } from './tray-menu.js';

const ready: AppState = {
  app: {
    version: '1.2.3',
    pcName: 'PC',
    computerName: 'PC',
    platform: 'windows',
    isDevelopment: false,
  },
  onboarding: 'done',
  relay: { status: 'connected', url: 'wss://relay.example.com' },
  devices: [],
  pairing: { status: 'idle' },
  claude: { account: { status: 'signed_in' }, login: { phase: 'idle' } },
  browser: { installed: true },
  connectors: { items: [], custom: [], clients: [] },
  workspaces: [],
  work: { running: 0, queued: 0, approvals: 0, paused: false },
  restoreNotice: false,
  update: { status: 'idle' },
  settings: {
    theme: 'system',
    closeAction: 'ask',
    launchAtLogin: false,
    keepAwakeForSchedules: false,
    notifications: true,
    blockedSites: [],
  },
};
const working = { running: 1, queued: 0, approvals: 0, paused: false };
const device = (online: boolean) => ({
  id: randomUUID(),
  name: '폰',
  pairedAt: 0,
  lastSeenAt: null,
  online,
});

const folder = (name: string, missing: boolean) => ({
  id: randomUUID(),
  name,
  path: `C:\\${name}`,
  permissionMode: 'ask' as const,
  missing,
});

function open(state: AppState | undefined) {
  const actions = {
    open: vi.fn<TrayActions['open']>(),
    openFolder: vi.fn<TrayActions['openFolder']>(),
    setPaused: vi.fn<TrayActions['setPaused']>(),
    interruptAll: vi.fn<TrayActions['interruptAll']>(),
    reconnect: vi.fn<TrayActions['reconnect']>(),
    setLaunchAtLogin: vi.fn<TrayActions['setLaunchAtLogin']>(),
    openLogs: vi.fn<TrayActions['openLogs']>(),
    checkForUpdate: vi.fn<TrayActions['checkForUpdate']>(),
    restart: vi.fn<TrayActions['restart']>(),
    quit: vi.fn<TrayActions['quit']>(),
  } satisfies TrayActions;
  const items = buildTrayMenu(state, { appName: '테더캣', actions });
  const item = (label: string) => {
    const found = items.find((candidate) => candidate.label === label);
    if (!found) throw new Error(`${label} 항목이 없습니다.`);
    return found;
  };
  return { actions, items, item, click: (label: string) => press(item(label)) };
}

/** 누른 항목의 정보는 쓰지 않으므로 주지 않습니다. */
function press({ enabled, click }: MenuItemConstructorOptions): void {
  expect(enabled).not.toBe(false);
  if (click) Reflect.apply(click, undefined, []);
}

const labels = (items: MenuItemConstructorOptions[]) =>
  items.map(({ type, label }) => (type === 'separator' ? '---' : label));

describe('트레이 메뉴', () => {
  it('정해진 묶음과 순서로 보입니다', () => {
    expect(labels(open(ready).items)).toEqual([
      '연결됨',
      '접속한 폰 없음',
      '진행 중인 작업 없음',
      '---',
      '테더캣 열기',
      '폰 연결',
      '작업 폴더',
      '---',
      '새 작업 받지 않기',
      '진행 중인 작업 모두 중단',
      '---',
      '다시 연결',
      'Windows 시작 시 실행',
      '설정',
      '진단 로그',
      '---',
      '버전 1.2.3',
      '업데이트 확인',
      '다시 시작',
      '종료',
    ]);
  });

  it('맥에서는 맥의 문구를 쓰고, 업데이트 확인을 막습니다', () => {
    const { item } = open({
      ...ready,
      app: { ...ready.app, platform: 'macos' },
      update: { status: 'unsupported' },
    });
    expect(item('로그인 시 열기').enabled).toBe(true);
    expect(item('업데이트 확인').enabled).toBe(false);
  });

  it('상태를 읽기 전에도 열고 종료할 수 있습니다', () => {
    const menu = open(undefined);
    expect(labels(menu.items)).toEqual(['테더캣 열기', '---', '종료']);
    menu.click('종료');
    expect(menu.actions.quit).toHaveBeenCalledOnce();
  });

  it('접속한 폰, 진행 중인 작업, 승인 대기 수를 보이고 누를 수 없게 합니다', () => {
    const { item } = open({
      ...ready,
      devices: [device(true), device(false), device(true)],
      work: { running: 2, queued: 1, approvals: 1, paused: false },
    });
    expect(item('접속한 폰 2대').enabled).toBe(false);
    expect(item('진행 중인 작업 2개 · 순서 대기 1개 · 승인 대기 1개').enabled).toBe(false);
    expect(item('연결됨').enabled).toBe(false);
    expect(item('버전 1.2.3').enabled).toBe(false);
  });

  it('모든 항목이 맡은 일을 합니다', () => {
    const { actions, click } = open({ ...ready, work: working });
    click('테더캣 열기');
    click('폰 연결');
    click('설정');
    expect(actions.open.mock.calls).toEqual([[], ['devices'], ['settings']]);
    click('새 작업 받지 않기');
    expect(actions.setPaused).toHaveBeenCalledWith(true);
    click('Windows 시작 시 실행');
    expect(actions.setLaunchAtLogin).toHaveBeenCalledWith(true);
    for (const [label, action] of [
      ['진행 중인 작업 모두 중단', actions.interruptAll],
      ['다시 연결', actions.reconnect],
      ['진단 로그', actions.openLogs],
      ['업데이트 확인', actions.checkForUpdate],
      ['다시 시작', actions.restart],
      ['종료', actions.quit],
    ] as const) {
      click(label);
      expect(action).toHaveBeenCalledOnce();
    }
  });

  it('최초 설정 중에는 설정이 끝나야 할 수 있는 일을 막습니다', () => {
    const { item } = open({
      ...ready,
      onboarding: 'relay',
      relay: { status: 'unregistered', url: null },
    });
    for (const label of ['폰 연결', '설정', '새 작업 받지 않기', '다시 연결', '업데이트 확인']) {
      expect(item(label).enabled).toBe(false);
    }
    expect(item('설정을 마쳐 주세요')).toBeDefined();
    expect(item('진단 로그').enabled).not.toBe(false);
  });

  it('체크 항목은 지금 상태를 보이고 반대로 바꿉니다', () => {
    const { actions, item, click } = open({
      ...ready,
      work: { ...working, paused: true },
      settings: { ...ready.settings, launchAtLogin: true },
    });
    expect(item('새 작업 받지 않기').checked).toBe(true);
    expect(item('Windows 시작 시 실행').checked).toBe(true);
    click('새 작업 받지 않기');
    click('Windows 시작 시 실행');
    expect(actions.setPaused).toHaveBeenCalledWith(false);
    expect(actions.setLaunchAtLogin).toHaveBeenCalledWith(false);
  });

  it('새 버전이 있으면 설정 화면에서 설치하게 합니다', () => {
    const update = { status: 'available', version: '1.3.0', notes: '' } as const;
    const { actions, click } = open({ ...ready, update });
    click('새 버전 설치');
    expect(actions.open).toHaveBeenCalledWith('settings');
    expect(actions.checkForUpdate).not.toHaveBeenCalled();
  });

  it('멈출 작업이 있을 때만 중단할 수 있습니다', () => {
    const canInterrupt = (work: AppState['work']) =>
      open({ ...ready, work }).item('진행 중인 작업 모두 중단').enabled;
    expect(canInterrupt(ready.work)).toBe(false);
    expect(canInterrupt(working)).toBe(true);
    expect(canInterrupt({ ...ready.work, queued: 1 })).toBe(true);
    // 보관한 메시지만 있으면 멈출 작업이 없습니다.
    expect(canInterrupt({ ...ready.work, queued: 1, paused: true })).toBe(false);
  });

  it('작업 폴더를 열고, 사라진 폴더는 막습니다', () => {
    expect(open(ready).item('작업 폴더').enabled).toBe(false);
    const { actions, item } = open({
      ...ready,
      workspaces: [folder('R&D', false), folder('옛 문서', true)],
    });
    const { submenu } = item('작업 폴더');
    if (!Array.isArray(submenu)) throw new Error('하위 메뉴가 없습니다.');
    expect(submenu.map(({ label, enabled }) => [label, enabled])).toEqual([
      ['R&&D', true],
      ['옛 문서 (찾을 수 없음)', false],
    ]);
    const [first] = submenu;
    if (first) press(first);
    expect(actions.openFolder).toHaveBeenCalledWith('C:\\R&D');
  });

  it('개발 실행에서는 자동 실행과 다시 시작을 막습니다', () => {
    const { item } = open({
      ...ready,
      app: { ...ready.app, isDevelopment: true },
      settings: { ...ready.settings, launchAtLogin: null },
    });
    expect(item('Windows 시작 시 실행').enabled).toBe(false);
    expect(item('다시 시작').enabled).toBe(false);
  });
});

describe('트레이 아이콘', () => {
  it('끊김, 승인 대기, 작업 중을 구분하고 급한 것을 먼저 보입니다', () => {
    const waiting = { ...working, approvals: 1 };
    expect(trayStatus(ready)).toBe('normal');
    expect(trayStatus({ ...ready, work: working })).toBe('working');
    expect(trayStatus({ ...ready, work: waiting })).toBe('approval');
    const offline: AppState = { ...ready, relay: { ...ready.relay, status: 'disconnected' } };
    expect(trayStatus({ ...offline, work: waiting })).toBe('offline');
    // 켤 때마다 끊긴 것처럼 깜박이지 않습니다.
    const connecting: AppState = { ...ready, relay: { ...ready.relay, status: 'connecting' } };
    expect(trayStatus(connecting)).toBe('normal');
  });
});
