import type { ClaudeAuthState } from '@tethercat/agent';
import type { AppSettings, WorkspaceView, WorkSummary } from '@tethercat/core';
import type { AppState } from '../shared/app-state.js';

interface StateSources {
  app: AppState['app'];
  relay: AppState['relay'];
  devices: AppState['devices'];
  pairing: AppState['pairing'];
  claude: ClaudeAuthState;
  browser: AppState['browser'];
  connectors: AppState['connectors'];
  workspaces: WorkspaceView[];
  work: WorkSummary;
  settings: AppSettings;
  launchAtLogin: boolean | null;
  update: AppState['update'];
}

export function buildAppState(sources: StateSources): AppState {
  const {
    app,
    relay,
    devices,
    pairing,
    claude,
    browser,
    connectors,
    workspaces,
    work,
    settings,
    launchAtLogin,
    update,
  } = sources;
  return {
    app,
    relay,
    devices,
    pairing,
    claude,
    browser,
    connectors,
    workspaces: workspaces.map(({ id, name, path, permissionMode, missing }) => ({
      id,
      name,
      path,
      permissionMode,
      missing,
    })),
    work,
    update,
    restoreNotice: settings.restoreNotice,
    settings: {
      theme: settings.theme,
      closeAction: settings.closeAction,
      launchAtLogin,
      keepAwakeForSchedules: settings.keepAwakeForSchedules,
      notifications: settings.notifications,
      blockedSites: settings.blockedSites,
    },
    onboarding: onboardingStep(sources),
  };
}

/** 끝낸 단계는 건너뜁니다. 저장된 상태로 계산하므로 중간에 꺼도 이어서 할 수 있습니다. */
export function onboardingStep({
  relay,
  claude,
  settings,
}: Pick<StateSources, 'relay' | 'claude' | 'settings'>): AppState['onboarding'] {
  // 다 끝낸 뒤 로그아웃하거나 등록이 풀리면 최초 설정이 아니라 상태 화면에서 안내합니다.
  if (settings.onboardingDone) return 'done';
  if (relay.url === null || relay.status === 'locked') return 'relay';
  if (claude.account.status !== 'signed_in') return 'claude';
  return settings.workspaceStepDone ? 'phone' : 'workspace';
}
