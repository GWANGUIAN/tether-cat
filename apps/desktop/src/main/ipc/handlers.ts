import type { ClaudeAuth } from '@tethercat/agent';
import { parseSite } from '@tethercat/browser';
import type { ConnectorService } from '@tethercat/connectors';
import type { PcNameService, Store, WorkspaceService } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { z } from 'zod';
import type { AppState } from '../../shared/app-state.js';
import { ipcContract, type IpcMethod } from '../../shared/ipc-contract.js';
import type { BackupService } from '../backup/backup-service.js';
import { describeCommand, splitCommand } from '../connectors/local-command.js';
import type { DiagnosticLog } from '../diagnostic-log.js';
import type { FileSaver } from '../files/file-saver.js';
import type { RelayService } from '../relay/relay-service.js';
import type { AppActions } from '../shell/app-actions.js';
import type { DesktopShell } from '../shell/desktop-shell.js';
import type { UpdateService } from '../updates/update-service.js';

const LOG_LINES = 300;

export interface IpcServices {
  store: Store;
  pcName: PcNameService;
  workspaces: WorkspaceService;
  connectors: ConnectorService;
  relay: RelayService;
  claude: ClaudeAuth;
  backup: BackupService;
  updates: UpdateService;
  log: DiagnosticLog;
  shell: DesktopShell;
  actions: AppActions;
  readState: () => Promise<AppState>;
  files: FileSaver;
  /** 설치한 앱에는 없습니다. */
}

/** 검증하지 않은 값을 받아, 검증한 입력으로 실행하고 검증한 결과를 돌려줍니다. */
export type IpcHandler = (input: unknown) => Promise<unknown>;

function handle<I, O>(
  contract: { input: z.ZodType<I>; output: z.ZodType<O> },
  run: (input: I) => O | Promise<O>,
): IpcHandler {
  return async (raw) => {
    const input = contract.input.safeParse(raw);
    if (!input.success) {
      throw new AppErrorException(
        createAppError(
          'INVALID_INPUT',
          tr('입력한 값이 올바르지 않습니다.', 'The value you entered isn’t valid.'),
        ),
      );
    }
    return contract.output.parse(await run(input.data));
  };
}

/** 화면의 요청을 담당하는 곳으로 넘깁니다. 규칙은 이곳이 아니라 각 서비스에 둡니다. */
export function createIpcHandlers({
  store,
  pcName,
  workspaces,
  connectors,
  relay,
  claude,
  backup,
  updates,
  log,
  shell,
  actions,
  readState,
  files,
}: IpcServices): Record<IpcMethod, IpcHandler> {
  return {
    getState: handle(ipcContract.getState, readState),
    registerRelay: handle(ipcContract.registerRelay, async (input) => {
      await relay.register(input);
    }),
    reconnectRelay: handle(ipcContract.reconnectRelay, async () => {
      await relay.reconnect();
    }),
    startPairing: handle(ipcContract.startPairing, ({ kind }) => relay.pairing.start(kind)),
    cancelPairing: handle(ipcContract.cancelPairing, () => {
      relay.pairing.cancel();
      return undefined;
    }),
    answerPairing: handle(ipcContract.answerPairing, (answer) => {
      relay.pairing.answer(answer);
      return undefined;
    }),
    createInstallLink: handle(ipcContract.createInstallLink, () => relay.createInstallLink()),
    revokeDevice: handle(ipcContract.revokeDevice, async ({ id }) => {
      await relay.devices.revoke(id);
    }),
    loginClaude: handle(ipcContract.loginClaude, async ({ mode }) => {
      await claude.login(mode);
    }),
    cancelClaudeLogin: handle(ipcContract.cancelClaudeLogin, async () => {
      await claude.cancelLogin();
    }),
    logoutClaude: handle(ipcContract.logoutClaude, async () => {
      await claude.logout();
    }),
    refreshClaude: handle(ipcContract.refreshClaude, async () => {
      await claude.refresh();
    }),
    addWorkspace: handle(ipcContract.addWorkspace, async () => {
      const path = await shell.pickFolder();
      if (path === undefined) return { added: false };
      await workspaces.add(path);
      return { added: true };
    }),
    openFolderPermissions: handle(ipcContract.openFolderPermissions, async () => {
      await shell.openFolderPermissions();
    }),
    updateWorkspace: handle(ipcContract.updateWorkspace, ({ id, name, permissionMode }) => {
      workspaces.update(id, {
        ...(name !== undefined && { name }),
        ...(permissionMode !== undefined && { permissionMode }),
      });
      return undefined;
    }),
    removeWorkspace: handle(ipcContract.removeWorkspace, ({ id }) => {
      workspaces.remove(id);
      return undefined;
    }),
    updateSettings: handle(
      ipcContract.updateSettings,
      ({ theme, closeAction, launchAtLogin, keepAwakeForSchedules, notifications }) => {
        if (theme !== undefined) {
          store.settings.update({ theme });
          shell.applyTheme(theme);
        }
        if (closeAction !== undefined) store.settings.update({ closeAction });
        if (keepAwakeForSchedules !== undefined) store.settings.update({ keepAwakeForSchedules });
        if (notifications !== undefined) store.settings.update({ notifications });
        if (launchAtLogin !== undefined) shell.setLaunchAtLogin(launchAtLogin);
        return undefined;
      },
    ),
    changeLanguage: handle(ipcContract.changeLanguage, async ({ language }) => {
      await actions.changeLanguage(language);
    }),
    blockSite: handle(ipcContract.blockSite, ({ site: text }) => {
      const site = parseSite(text);
      if (site === undefined) {
        throw new AppErrorException(
          createAppError(
            'INVALID_INPUT',
            tr(
              '사이트 주소를 확인해 주세요. 예: example.com',
              'Check the site address. e.g. example.com',
            ),
          ),
        );
      }
      const { blockedSites } = store.settings.get();
      store.settings.update({ blockedSites: [...new Set([...blockedSites, site])].toSorted() });
      return undefined;
    }),
    unblockSite: handle(ipcContract.unblockSite, ({ site }) => {
      const { blockedSites } = store.settings.get();
      store.settings.update({ blockedSites: blockedSites.filter((saved) => saved !== site) });
      return undefined;
    }),
    connectConnector: handle(ipcContract.connectConnector, async ({ id, method }) => {
      await connectors.connect(id, method);
    }),
    checkConnector: handle(ipcContract.checkConnector, ({ id }) => connectors.check(id)),
    reopenConnectorBrowser: handle(ipcContract.reopenConnectorBrowser, ({ id }) =>
      connectors.reopenBrowser(id),
    ),
    readConnectorCode: handle(ipcContract.readConnectorCode, async ({ id }) => ({
      code: connectors.userCode(id),
    })),
    disconnectConnector: handle(ipcContract.disconnectConnector, async ({ id }) => {
      await connectors.disconnect(id);
    }),
    testConnector: handle(ipcContract.testConnector, ({ id }) => connectors.test(id)),
    addRemoteConnector: handle(ipcContract.addRemoteConnector, async ({ name, url }) => {
      await connectors.addCustom({ name, target: { kind: 'remote', url } });
    }),
    addLocalConnector: handle(ipcContract.addLocalConnector, async ({ name, command: text }) => {
      const target = splitCommand(text);
      // 확인 창은 main이 띄웁니다. 폰이나 화면이 대신 허용하지 못합니다.
      const isAllowed = await shell.confirm({
        title: tr('이 명령을 PC에서 실행할까요?', 'Run this command on your PC?'),
        detail: tr(
          `${describeCommand(target)}\n\n이 PC의 파일과 인터넷을 모두 쓸 수 있는 프로그램입니다. 만든 곳을 믿을 수 있을 때만 허용하세요. 연동을 켠 채팅에서 작업할 때마다 실행합니다.`,
          `${describeCommand(target)}\n\nThis program can use all files on this PC and the internet. Only allow it if you trust who made it. It runs whenever a chat with this connector turned on is working.`,
        ),
        actionLabel: tr('허용하고 추가', 'Allow and add'),
      });
      if (isAllowed) await connectors.addCustom({ name, target: { kind: 'local', ...target } });
      return { added: isAllowed };
    }),
    removeConnector: handle(ipcContract.removeConnector, async ({ id }) => {
      await connectors.removeCustom(id);
    }),
    registerConnectorClient: handle(
      ipcContract.registerConnectorClient,
      async ({ group, id, secret }) => {
        await connectors.setClient(group, { id, secret });
      },
    ),
    hideToTray: handle(ipcContract.hideToTray, () => {
      actions.hideToTray();
      return undefined;
    }),
    finishOnboardingStep: handle(ipcContract.finishOnboardingStep, ({ step }) => {
      store.settings.update(
        step === 'workspace' ? { workspaceStepDone: true } : { onboardingDone: true },
      );
      return undefined;
    }),
    createBackup: handle(ipcContract.createBackup, ({ password }) => backup.create(password)),
    restoreBackup: handle(ipcContract.restoreBackup, ({ password }) => backup.restore(password)),
    dismissRestoreNotice: handle(ipcContract.dismissRestoreNotice, () => {
      store.settings.update({ restoreNotice: false });
      return undefined;
    }),
    renamePc: handle(ipcContract.renamePc, ({ name }) => {
      pcName.rename(name);
      return undefined;
    }),
    checkForUpdate: handle(ipcContract.checkForUpdate, async () => {
      await updates.check();
    }),
    downloadUpdate: handle(ipcContract.downloadUpdate, async () => {
      await updates.download();
    }),
    installUpdate: handle(ipcContract.installUpdate, async () => {
      await updates.install();
    }),
    saveFile: handle(ipcContract.saveFile, ({ blobId, name }) => files.saveBlob(blobId, name)),
    saveText: handle(ipcContract.saveText, ({ name, text }) => files.saveText(name, text)),
    revealSaved: handle(ipcContract.revealSaved, ({ savedId }) => {
      files.reveal(savedId);
      return undefined;
    }),
    openLink: handle(ipcContract.openLink, async ({ url }) => {
      await shell.openUrl(url);
    }),
    readLog: handle(ipcContract.readLog, () => ({ lines: log.readRecent(LOG_LINES) })),
    openLogFolder: handle(ipcContract.openLogFolder, async () => {
      await shell.openFolder(log.dir);
    }),
  };
}
