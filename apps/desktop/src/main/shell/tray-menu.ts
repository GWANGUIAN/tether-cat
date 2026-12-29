import type { MenuItemConstructorOptions } from 'electron';
import type { AppState, PageId } from '../../shared/app-state.js';
import { connectionSummary } from '../../shared/connection-summary.js';
import { platformWords } from '../../shared/platform-words.js';

/** 메뉴에서 고를 수 있는 일입니다. 확인이 필요한 일은 `AppActions`가 묻습니다. */
export interface TrayActions {
  open(page?: PageId): void;
  openFolder(path: string): void;
  setPaused(paused: boolean): void;
  interruptAll(): void;
  reconnect(): void;
  setLaunchAtLogin(enabled: boolean): void;
  openLogs(): void;
  checkForUpdate(): void;
  restart(): void;
  quit(): void;
}

/** 이름은 `ui`의 트레이 그림 파일 이름과 같습니다. */
export type TrayStatus = 'normal' | 'offline' | 'approval' | 'working';

export function trayStatus(state: AppState): TrayStatus {
  const { level } = connectionSummary(state);
  if (level === 'offline' || level === 'attention') return 'offline';
  if (state.work.approvals > 0) return 'approval';
  return state.work.running > 0 ? 'working' : 'normal';
}

/** 상태를 읽기 전이나 앱을 켜지 못했을 때도 열기와 종료는 할 수 있습니다. */
export function buildTrayMenu(
  state: AppState | undefined,
  { appName, actions }: { appName: string; actions: TrayActions },
): MenuItemConstructorOptions[] {
  const open = { label: `${appName} 열기`, click: () => actions.open() };
  const quit = { label: '종료', click: () => actions.quit() };
  if (!state) return [open, { type: 'separator' }, quit];

  const { work, relay, settings, workspaces, devices } = state;
  const isReady = state.onboarding === 'done';
  const online = devices.filter((device) => device.online).length;
  const hasUpdate = ['available', 'downloading', 'ready'].includes(state.update.status);
  // 새 작업을 받지 않는 동안 보관한 메시지는 멈출 작업이 아닙니다.
  const canInterrupt = work.running > 0 || (work.queued > 0 && !work.paused);
  return [
    info(connectionSummary(state).text),
    info(online > 0 ? `접속한 폰 ${online}대` : '접속한 폰 없음'),
    info(describeWork(work)),
    { type: 'separator' },
    open,
    { label: '폰 연결', enabled: isReady, click: () => actions.open('devices') },
    {
      label: '작업 폴더',
      enabled: workspaces.length > 0,
      submenu: workspaces.map(({ name, path, missing }) => ({
        label: missing ? `${escapeLabel(name)} (찾을 수 없음)` : escapeLabel(name),
        enabled: !missing,
        click: () => actions.openFolder(path),
      })),
    },
    { type: 'separator' },
    {
      label: '새 작업 받지 않기',
      type: 'checkbox',
      checked: work.paused,
      enabled: isReady,
      click: () => actions.setPaused(!work.paused),
    },
    {
      label: '진행 중인 작업 모두 중단',
      enabled: canInterrupt,
      click: () => actions.interruptAll(),
    },
    { type: 'separator' },
    {
      label: '다시 연결',
      enabled: ['connected', 'disconnected', 'rejected'].includes(relay.status),
      click: () => actions.reconnect(),
    },
    {
      label: platformWords[state.app.platform].launchAtLogin,
      type: 'checkbox',
      checked: settings.launchAtLogin === true,
      // 개발 실행은 등록할 수 없습니다.
      enabled: settings.launchAtLogin !== null,
      click: () => actions.setLaunchAtLogin(settings.launchAtLogin !== true),
    },
    { label: '설정', enabled: isReady, click: () => actions.open('settings') },
    { label: '진단 로그', click: () => actions.openLogs() },
    { type: 'separator' },
    info(`버전 ${state.app.version}`),
    {
      label: hasUpdate ? '새 버전 설치' : '업데이트 확인',
      enabled: isReady && state.update.status !== 'unsupported',
      click: () => (hasUpdate ? actions.open('settings') : actions.checkForUpdate()),
    },
    // 개발 실행은 앱이 꺼지면 화면 서버도 끝나 다시 켤 수 없습니다.
    { label: '다시 시작', enabled: !state.app.isDevelopment, click: () => actions.restart() },
    quit,
  ];
}

const info = (label: string): MenuItemConstructorOptions => ({ label, enabled: false });

function describeWork({ running, queued, approvals }: AppState['work']): string {
  if (running + queued === 0) return '진행 중인 작업 없음';
  return [
    `진행 중인 작업 ${running}개`,
    ...(queued > 0 ? [`순서 대기 ${queued}개`] : []),
    `승인 대기 ${approvals}개`,
  ].join(' · ');
}

/** 메뉴는 `&` 다음 글자를 단축키로 바꿉니다. */
const escapeLabel = (text: string) => text.replaceAll('&', '&&');
