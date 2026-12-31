import type { MenuItemConstructorOptions } from 'electron';
import type { AppState, PageId } from '../../shared/app-state.js';
import { connectionSummary } from '../../shared/connection-summary.js';
import { platformWords } from '../../shared/platform-words.js';
import { t } from '../../messages/index.js';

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
  const open = { label: t('shell.open-app-name', { appName }), click: () => actions.open() };
  const quit = { label: t('shell.quit'), click: () => actions.quit() };
  if (!state) return [open, { type: 'separator' }, quit];

  const { work, relay, settings, workspaces, devices } = state;
  const isReady = state.onboarding === 'done';
  const online = devices.filter((device) => device.online).length;
  const hasUpdate = ['available', 'downloading', 'ready'].includes(state.update.status);
  // 새 작업을 받지 않는 동안 보관한 메시지는 멈출 작업이 아닙니다.
  const canInterrupt = work.running > 0 || (work.queued > 0 && !work.paused);
  return [
    info(connectionSummary(state).text),
    info(online > 0 ? t('shell.online-phones-online', { online }) : t('shell.no-phones-online')),
    info(describeWork(work)),
    { type: 'separator' },
    open,
    {
      label: t('shell.connect-phone'),
      enabled: isReady,
      click: () => actions.open('devices'),
    },
    {
      label: t('shell.working-folders'),
      enabled: workspaces.length > 0,
      submenu: workspaces.map(({ name, path, missing }) => ({
        label: missing ? t('shell.name-not-found', { name: escapeLabel(name) }) : escapeLabel(name),
        enabled: !missing,
        click: () => actions.openFolder(path),
      })),
    },
    { type: 'separator' },
    {
      label: t('shell.pause-new-tasks'),
      type: 'checkbox',
      checked: work.paused,
      enabled: isReady,
      click: () => actions.setPaused(!work.paused),
    },
    {
      label: t('shell.stop-all-running-tasks'),
      enabled: canInterrupt,
      click: () => actions.interruptAll(),
    },
    { type: 'separator' },
    {
      label: t('shell.reconnect'),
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
    { label: t('shell.settings'), enabled: isReady, click: () => actions.open('settings') },
    { label: t('shell.diagnostic-log'), click: () => actions.openLogs() },
    { type: 'separator' },
    info(t('shell.version', { version: state.app.version })),
    {
      label: hasUpdate ? t('shell.install-new-version') : t('shell.check-for-updates'),
      enabled: isReady && state.update.status !== 'unsupported',
      click: () => (hasUpdate ? actions.open('settings') : actions.checkForUpdate()),
    },
    // 개발 실행은 앱이 꺼지면 화면 서버도 끝나 다시 켤 수 없습니다.
    {
      label: t('shell.restart'),
      enabled: !state.app.isDevelopment,
      click: () => actions.restart(),
    },
    quit,
  ];
}

const info = (label: string): MenuItemConstructorOptions => ({ label, enabled: false });

function describeWork({ running, queued, approvals }: AppState['work']): string {
  if (running + queued === 0) return t('shell.no-running-tasks');
  return [
    t('shell.running-tasks', { running }),
    ...(queued > 0 ? [t('shell.queued-waiting-in-line', { queued })] : []),
    t('shell.approvals-waiting-for-approval', { approvals }),
  ].join(' · ');
}

/** 메뉴는 `&` 다음 글자를 단축키로 바꿉니다. */
const escapeLabel = (text: string) => text.replaceAll('&', '&&');
