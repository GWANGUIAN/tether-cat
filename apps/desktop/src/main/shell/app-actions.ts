import type { RoomService, SettingsStore } from '@tethercat/core';
import { currentLanguage, type Language, plural, tr } from '@tethercat/protocol';
import type { DesktopShell } from './desktop-shell.js';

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
    const detail = tr(
      `진행 중인 작업 ${count}개가 중단됩니다. 이미 끝낸 부분은 그대로 남습니다.`,
      `${plural(count, 'running task')} will be stopped. Parts that are already finished stay as they are.`,
    );
    return (await ask(() => shell.confirm({ title, detail, actionLabel }))) === true;
  };

  const hideToTray = (): void => {
    shell.hideWindow();
    if (settings.get().trayNoticeShown) return;
    settings.update({ trayNoticeShown: true });
    shell.notifyHidden();
  };

  const quit = async (): Promise<void> => {
    if (
      await mayInterrupt(
        tr('작업을 중단하고 종료할까요?', 'Stop tasks and quit?'),
        tr('중단하고 종료', 'Stop and quit'),
      )
    )
      shell.quit();
  };

  return {
    hideToTray,
    quit,
    restart: async (): Promise<void> => {
      if (
        await mayInterrupt(
          tr('작업을 중단하고 다시 시작할까요?', 'Stop tasks and restart?'),
          tr('중단하고 다시 시작', 'Stop and restart'),
        )
      ) {
        shell.restart();
      }
    },
    /** 문구는 켤 때 정해지므로 앱을 다시 시작합니다. 취소하면 언어도 그대로입니다. */
    changeLanguage: async (language: Language): Promise<void> => {
      if (language === currentLanguage()) return;
      if (
        await mayInterrupt(
          tr('작업을 중단하고 언어를 바꿀까요?', 'Stop tasks and change the language?'),
          tr('중단하고 바꾸기', 'Stop and change'),
        )
      ) {
        saveLanguage(language);
        shell.restart();
      }
    },
    interruptAll: async (): Promise<void> => {
      if (
        await mayInterrupt(
          tr('진행 중인 작업을 모두 중단할까요?', 'Stop all running tasks?'),
          tr('모두 중단', 'Stop all'),
        )
      ) {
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
