import type { RoomService } from '@tethercat/core';
import { createMemoryStore } from '@tethercat/core/testing';
import type { Language } from '@tethercat/protocol';
import { describe, expect, it, vi } from 'vitest';
import { createAppActions } from './app-actions.js';
import type { DesktopShell } from './desktop-shell.js';

const idle = { running: 0, queued: 0, approvals: 0, paused: false };

function setUp(work = idle, closeOnlyHides = false) {
  const { settings } = createMemoryStore();
  const shell = {
    pickFolder: vi.fn<DesktopShell['pickFolder']>(),
    pickBackupTarget: vi.fn<DesktopShell['pickBackupTarget']>(),
    pickSaveTarget: vi.fn<DesktopShell['pickSaveTarget']>(),
    revealFile: vi.fn<DesktopShell['revealFile']>(),
    isWindowFocused: vi.fn<DesktopShell['isWindowFocused']>(),
    notify: vi.fn<DesktopShell['notify']>(),
    pickBackup: vi.fn<DesktopShell['pickBackup']>(),
    openFolder: vi.fn<DesktopShell['openFolder']>(),
    openFolderPermissions: vi.fn<DesktopShell['openFolderPermissions']>(),
    openUrl: vi.fn<(url: string) => Promise<void>>(),
    isScreenLocked: () => false,
    applyTheme: vi.fn<DesktopShell['applyTheme']>(),
    launchAtLogin: vi.fn<DesktopShell['launchAtLogin']>(),
    setLaunchAtLogin: vi.fn<DesktopShell['setLaunchAtLogin']>(),
    confirm: vi.fn<DesktopShell['confirm']>(async () => true),
    chooseCloseAction: vi.fn<DesktopShell['chooseCloseAction']>(async () => undefined),
    setKeepAwake: vi.fn<DesktopShell['setKeepAwake']>(),
    hideWindow: vi.fn<DesktopShell['hideWindow']>(),
    notifyHidden: vi.fn<DesktopShell['notifyHidden']>(),
    quit: vi.fn<DesktopShell['quit']>(),
    restart: vi.fn<DesktopShell['restart']>(),
    installUpdate: vi.fn<DesktopShell['installUpdate']>(),
  };
  const interruptAll = vi.fn<RoomService['interruptAll']>(async () => {});
  const saveLanguage = vi.fn<(language: Language) => void>();
  const actions = createAppActions({
    rooms: { work: () => work, interruptAll },
    settings,
    shell,
    saveLanguage,
    closeOnlyHides,
  });
  return { actions, settings, shell, interruptAll, saveLanguage };
}

const working = { ...idle, running: 1, queued: 1 };

describe('작업 중 확인', () => {
  it('작업이 없으면 묻지 않고 종료하고 다시 시작합니다', async () => {
    // 보관한 메시지는 다시 켠 뒤에도 남으므로 묻지 않습니다.
    const { actions, shell } = setUp({ ...idle, queued: 2, paused: true });
    await actions.quit();
    await actions.restart();
    expect(shell.confirm).not.toHaveBeenCalled();
    expect(shell.quit).toHaveBeenCalledOnce();
    expect(shell.restart).toHaveBeenCalledOnce();
  });

  it('작업 중에 취소하면 아무것도 바뀌지 않습니다', async () => {
    const { actions, shell, interruptAll } = setUp(working);
    shell.confirm.mockResolvedValue(false);
    await actions.quit();
    await actions.restart();
    await actions.interruptAll();
    expect(shell.confirm).toHaveBeenCalledTimes(3);
    expect(shell.confirm.mock.calls[0]?.[0].detail).toContain('작업 2개');
    expect(shell.quit).not.toHaveBeenCalled();
    expect(shell.restart).not.toHaveBeenCalled();
    expect(interruptAll).not.toHaveBeenCalled();
  });

  it('확인하면 진행합니다', async () => {
    const { actions, shell, interruptAll } = setUp(working);
    await actions.interruptAll();
    expect(interruptAll).toHaveBeenCalledOnce();
    await actions.quit();
    expect(shell.quit).toHaveBeenCalledOnce();
  });

  it('언어를 바꾸면 저장하고 다시 시작하며, 작업 중에 취소하면 바꾸지 않습니다', async () => {
    const quiet = setUp();
    await quiet.actions.changeLanguage('ko');
    expect(quiet.shell.restart).not.toHaveBeenCalled();
    await quiet.actions.changeLanguage('en');
    expect(quiet.saveLanguage).toHaveBeenCalledExactlyOnceWith('en');
    expect(quiet.shell.restart).toHaveBeenCalledOnce();

    const busy = setUp(working);
    busy.shell.confirm.mockResolvedValue(false);
    await busy.actions.changeLanguage('en');
    expect(busy.saveLanguage).not.toHaveBeenCalled();
    expect(busy.shell.restart).not.toHaveBeenCalled();
  });

  it('묻는 동안 또 눌러도 대화상자를 하나만 띄웁니다', async () => {
    const { actions, shell } = setUp(working);
    let answer: ((confirmed: boolean) => void) | undefined;
    shell.confirm.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const first = actions.quit();
    await actions.quit();
    expect(shell.confirm).toHaveBeenCalledOnce();
    answer?.(true);
    await first;
    expect(shell.quit).toHaveBeenCalledOnce();
  });
});

describe('창 닫기', () => {
  it('처음에는 묻고, 고른 대로 기억합니다', async () => {
    const { actions, settings, shell } = setUp();
    await actions.close();
    expect(shell.hideWindow).not.toHaveBeenCalled();
    expect(settings.get().closeAction).toBe('ask');

    shell.chooseCloseAction.mockResolvedValue('tray');
    await actions.close();
    await actions.close();
    expect(shell.chooseCloseAction).toHaveBeenCalledTimes(2);
    expect(shell.hideWindow).toHaveBeenCalledTimes(2);
    expect(settings.get().closeAction).toBe('tray');
    // 고르면서 설명을 읽었으므로 알림을 또 띄우지 않습니다.
    expect(shell.notifyHidden).not.toHaveBeenCalled();
  });

  it('종료를 골라도 작업 중이면 한 번 더 확인합니다', async () => {
    const { actions, settings, shell } = setUp(working);
    settings.update({ closeAction: 'quit' });
    shell.confirm.mockResolvedValue(false);
    await actions.close();
    expect(shell.quit).not.toHaveBeenCalled();
    shell.confirm.mockResolvedValue(true);
    await actions.close();
    expect(shell.quit).toHaveBeenCalledOnce();
  });

  it('맥에서는 설정과 관계없이 묻지 않고 숨기기만 합니다', async () => {
    const { actions, settings, shell } = setUp(working, true);
    settings.update({ closeAction: 'quit' });
    await actions.close();
    expect(shell.hideWindow).toHaveBeenCalledOnce();
    expect(shell.chooseCloseAction).not.toHaveBeenCalled();
    expect(shell.quit).not.toHaveBeenCalled();
  });

  it('트레이로 내리기는 닫기 설정과 관계없이 트레이로 보내고 처음 한 번만 알립니다', async () => {
    const { actions, settings, shell } = setUp(working);
    settings.update({ closeAction: 'quit' });
    actions.hideToTray();
    actions.hideToTray();
    expect(shell.hideWindow).toHaveBeenCalledTimes(2);
    expect(shell.notifyHidden).toHaveBeenCalledOnce();
    expect(shell.quit).not.toHaveBeenCalled();
  });
});
