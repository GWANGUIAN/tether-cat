import type { RoomService, SettingsStore } from '@tethercat/core';
import { currentLanguage, type Language } from '@tethercat/i18n';
import type { DesktopShell } from './desktop-shell.js';
import { t } from '../../messages/index.js';

export interface AppActionsOptions {
  rooms: Pick<RoomService, 'work' | 'interruptAll'>;
  settings: SettingsStore;
  shell: DesktopShell;
  saveLanguage: (language: Language) => void;
  /** 맥 앱처럼 창을 닫으면 묻지 않고 숨기기만 합니다. */
  closeOnlyHides: boolean;
}

/** 창을 닫거나 앱을 끝내는 일입니다. 하던 작업이 끊기면 먼저 물어봅니다. */
export function createAppActions({
  rooms,
  settings,
  shell,
  saveLanguage,
  closeOnlyHides,
}: AppActionsOptions) {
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
    const detail = t('shell.count-running-tasks', { count });
    return (await ask(() => shell.confirm({ title, detail, actionLabel }))) === true;
  };

  const hideToTray = (): void => {
    shell.hideWindow();
    if (settings.get().trayNoticeShown) return;
    settings.update({ trayNoticeShown: true });
    shell.notifyHidden();
  };

  const quit = async (): Promise<void> => {
    if (await mayInterrupt(t('shell.stop-tasks-and-quit'), t('shell.stop-and-quit'))) shell.quit();
  };

  return {
    hideToTray,
    quit,
    restart: async (): Promise<void> => {
      if (await mayInterrupt(t('shell.stop-tasks-and-restart'), t('shell.stop-and-restart'))) {
        shell.restart();
      }
    },
    /** 문구는 켤 때 정해지므로 앱을 다시 시작합니다. 취소하면 언어도 그대로입니다. */
    changeLanguage: async (language: Language): Promise<void> => {
      if (language === currentLanguage()) return;
      if (
        await mayInterrupt(t('shell.stop-tasks-and-change-language'), t('shell.stop-and-change'))
      ) {
        saveLanguage(language);
        shell.restart();
      }
    },
    interruptAll: async (): Promise<void> => {
      if (await mayInterrupt(t('shell.stop-all-running-tasks-question'), t('shell.stop-all'))) {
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
