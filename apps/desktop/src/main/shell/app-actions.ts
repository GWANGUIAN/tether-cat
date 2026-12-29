import type { RoomService, SettingsStore } from '@tethercat/core';
import type { DesktopShell } from './desktop-shell.js';

export interface AppActionsOptions {
  rooms: Pick<RoomService, 'work' | 'interruptAll'>;
  settings: SettingsStore;
  shell: DesktopShell;
  /** 맥 앱처럼 창을 닫으면 묻지 않고 숨기기만 합니다. */
  closeOnlyHides: boolean;
}

/** 창을 닫거나 앱을 끝내는 일입니다. 하던 작업이 끊기면 먼저 물어봅니다. */
export function createAppActions({ rooms, settings, shell, closeOnlyHides }: AppActionsOptions) {
  let isAsking = false;
  /** 대화상자를 하나만 띄웁니다. 이미 묻고 있으면 아무 일도 하지 않습니다. */
  const ask = async <T>(question: () => Promise<T>): Promise<T | undefined> => {
    if (isAsking) return undefined;
    isAsking = true;
    try {
      return await question();
    } finally {
      isAsking = false;
    }
  };

  /** 멈출 작업이 없으면 묻지 않습니다. */
  const mayInterrupt = async (title: string, actionLabel: string): Promise<boolean> => {
    const { running, queued, paused } = rooms.work();
    const count = running + (paused ? 0 : queued);
    if (count === 0) return true;
    const detail = `진행 중인 작업 ${count}개가 중단됩니다. 이미 끝낸 부분은 그대로 남습니다.`;
    return (await ask(() => shell.confirm({ title, detail, actionLabel }))) === true;
  };

  const hideToTray = (): void => {
    shell.hideWindow();
    if (settings.get().trayNoticeShown) return;
    settings.update({ trayNoticeShown: true });
    shell.notifyHidden();
  };

  const quit = async (): Promise<void> => {
    if (await mayInterrupt('작업을 중단하고 종료할까요?', '중단하고 종료')) shell.quit();
  };

  return {
    hideToTray,
    quit,
    restart: async (): Promise<void> => {
      if (await mayInterrupt('작업을 중단하고 다시 시작할까요?', '중단하고 다시 시작')) {
        shell.restart();
      }
    },
    interruptAll: async (): Promise<void> => {
      if (await mayInterrupt('진행 중인 작업을 모두 중단할까요?', '모두 중단')) {
        await rooms.interruptAll();
      }
    },
    /** 창의 닫기 버튼을 눌렀습니다. */
    close: async (): Promise<void> => {
      if (closeOnlyHides) {
        shell.hideWindow();
        return;
      }
      let { closeAction } = settings.get();
      if (closeAction === 'ask') {
        const chosen = await ask(() => shell.chooseCloseAction());
        if (!chosen) return;
        // 방금 설명을 읽고 골랐으므로 트레이 안내를 또 띄우지 않습니다.
        settings.update({ closeAction: chosen, trayNoticeShown: true });
        closeAction = chosen;
      }
      if (closeAction === 'tray') hideToTray();
      else await quit();
    },
  };
}

export type AppActions = ReturnType<typeof createAppActions>;
