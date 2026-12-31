import { mkdirSync } from 'node:fs';
import {
  ClaudeAuth,
  type ClaudeCli,
  createClaudeCli,
  createClaudeConnectorDirectory,
  createClaudeRunner,
  createClaudeUsageReader,
} from '@tethercat/agent';
import { PlaywrightBrowser } from '@tethercat/browser';
import { type CatalogEntry, ConnectorService } from '@tethercat/connectors';
import {
  type AgentRunner,
  type BrowserPort,
  ChangeStore,
  type ClaudeConnectorDirectory,
  createChatRequests,
  createScheduleTool,
  type ChatRequestsOptions,
  findRoomFolder,
  MyInfoService,
  Notifier,
  PcNameService,
  RoomService,
  ScheduleService,
  systemClock,
  TemplateService,
  WorkspaceService,
} from '@tethercat/core';
import { LocalEndpoint } from '@tethercat/link';
import type { RoomEvent } from '@tethercat/protocol';
import type { AppState } from '../shared/app-state.js';
import { type Encryption, FileSecretStore } from './adapters/secrets/file-secret-store.js';
import { FileBlobStore } from './adapters/file-blob-store.js';
import { createFolderLookup } from './adapters/folder-lookup.js';
import { privateFolders } from './adapters/private-folders.js';
import { backUp, openDatabase } from './adapters/store-sqlite/database.js';
import { createSqliteRequestLedger } from './adapters/store-sqlite/sqlite-request-ledger.js';
import { createSqliteStore } from './adapters/store-sqlite/sqlite-store.js';
import { buildAppState } from './app-state.js';
import { BackupService } from './backup/backup-service.js';
import { finishRestore } from './backup/restore-backup.js';
import { describeConnectors } from './connectors/describe-connectors.js';
import type { DiagnosticLog } from './diagnostic-log.js';
import { FileSaver } from './files/file-saver.js';
import { createIpcHandlers } from './ipc/handlers.js';
import { saveLanguage } from './language/language-file.js';
import type { DataPaths } from './paths.js';
import type { Platform } from './platform/index.js';
import { RelayService, type RelayServiceOptions } from './relay/relay-service.js';
import { createAppActions } from './shell/app-actions.js';
import { DesktopNotifier } from './shell/desktop-notifier.js';
import type { DesktopShell } from './shell/desktop-shell.js';
import { StatePublisher } from './state-publisher.js';
import { UpdateService } from './updates/update-service.js';

/** 요청 기록과 보고 있는 화면에서 이 PC의 창을 폰과 구별하는 이름입니다. */
const THIS_PC = 'this-pc';

export interface BootstrapOptions {
  /** 언어에 맞춘 앱 이름. 에이전트도 자신을 이 이름으로 부릅니다. */
  appName: string;
  version: string;
  platform: Platform;
  /** 설치하지 않고 개발 중에 실행한 앱입니다. */
  isDevelopment: boolean;
  paths: DataPaths;
  log: DiagnosticLog;
  /** 공식 Claude 실행 파일의 위치 */
  claudeExecutable: string;
  encryption: Encryption;
  shell: DesktopShell;
  onState: (state: AppState) => void;
  /** 채팅의 메시지를 화면에 보냅니다. 화면이 없으면 버려도 됩니다. */
  sendChat: (bytes: Uint8Array) => void;
  /** 테스트에서만 바꿉니다. */
  overrides?: {
    claudeCli?: ClaudeCli;
    agentRunner?: AgentRunner;
    browser?: BrowserPort & { stop: () => Promise<void> };
    claudeConnectors?: ClaudeConnectorDirectory;
    readUsage?: ChatRequestsOptions['readUsage'];
    connectorCatalog?: readonly CatalogEntry[];
    network?: RelayServiceOptions['network'];
  };
}

/** 포트에 실제 구현을 연결합니다. 업무 규칙은 `core`와 각 서비스에 둡니다. */
export function bootstrap({
  appName,
  version,
  platform,
  isDevelopment,
  paths,
  log,
  claudeExecutable,
  encryption,
  shell,
  onState,
  sendChat,
  overrides = {},
}: BootstrapOptions) {
  // DB를 열기 전에 바꿔야 합니다.
  if (finishRestore(paths)) log.write('backup.restored');
  for (const folder of [paths.claude, paths.scratch]) mkdirSync(folder, { recursive: true });
  const { pathRules, messages } = platform;
  const claudeRuntime = { executable: claudeExecutable, configDir: paths.claude };
  const db = openDatabase({ file: paths.database, backupDir: paths.backups });
  const store = createSqliteStore(db);
  const pcName = new PcNameService({
    settings: store.settings,
    computerName: platform.computerName(),
    onChange: () => stateChanged(),
  });

  const claude = new ClaudeAuth({
    cli: overrides.claudeCli ?? createClaudeCli(claudeRuntime, platform.login),
    onChange: ({ account, login }) => {
      // 계정 정보는 남기지 않습니다.
      log.write('claude.state', {
        account: account.status,
        login: login.phase === 'ended' ? login.result : login.phase,
      });
      stateChanged();
    },
  });

  const folderLookup = createFolderLookup({ messages });
  const workspaces = new WorkspaceService(
    store.workspaces,
    folderLookup,
    platform.protectedFolders(paths.root),
    pathRules,
  );

  const secrets = new FileSecretStore(paths.secrets, encryption);
  const myInfo = new MyInfoService({
    secrets,
    clock: systemClock,
    onError: (error) => log.writeError('my_info.failed', error),
  });
  const blobs = new FileBlobStore(paths.blobs, pathRules);
  const folders = privateFolders(paths.rooms);
  const browser =
    overrides.browser ??
    new PlaywrightBrowser({
      profileDir: paths.browser,
      downloadDir: paths.downloads,
      clock: systemClock,
      pathRules,
      blockedSites: () => store.settings.get().blockedSites,
    });
  const connectors = new ConnectorService({
    settings: store.settings,
    secrets,
    directory:
      overrides.claudeConnectors ?? createClaudeConnectorDirectory(claudeRuntime, paths.scratch),
    openBrowser: (url) => shell.openUrl(url),
    isScreenLocked: () => shell.isScreenLocked(),
    onChange: () => stateChanged(),
    onError: (error) => log.writeError('connector.failed', error),
    ...(overrides.connectorCatalog && { catalog: overrides.connectorCatalog }),
  });
  const rooms: RoomService = new RoomService({
    rooms: store.rooms,
    settings: store.settings,
    runner:
      overrides.agentRunner ??
      createClaudeRunner({
        assistantName: appName,
        ...claudeRuntime,
        pathRules,
        scratchFolder: paths.scratch,
        onError: (error) => log.writeError('agent.failed', error),
      }),
    clock: systemClock,
    pathRules,
    tools: [],
    roomTools: (room) => [
      createScheduleTool({
        room,
        schedules,
        clock: systemClock,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        folderName: store.workspaces.list().find(({ id }) => id === room.workspaceId)?.name,
        connectorName: (id) => connectors.list().find((item) => item.id === id)?.name ?? id,
      }),
    ],
    browser,
    myInfo,
    connectors,
    blobs,
    changes: new ChangeStore(paths.changes, pathRules),
    findFolder: (room) =>
      findRoomFolder(room, {
        workspaces: store.workspaces,
        folders: folderLookup,
        pathRules,
        createPrivateFolder: folders.create,
      }),
    deletePrivateFolder: folders.delete,
    onEvent: (event) => {
      relay.notifyEvents(event.roomId);
      chat.notifyEvents(event.roomId);
      notifier.onEvent(event);
      desktopNotifier.onEvent(event);
      schedules.onEvent(event);
      if (changesRoomList(event)) stateChanged();
      if (event.type !== 'run.finished') return;
      const { roomId, runId, status, durationMs, stepCount, error } = event;
      log.write('run.finished', {
        roomId,
        runId,
        status,
        durationMs,
        stepCount,
        code: error?.code,
      });
      if (error?.code === 'CLAUDE_LOGIN_REQUIRED') {
        claude.refresh().catch((failure: unknown) => log.writeError('claude.failed', failure));
      }
    },
    onForked: (roomId) => {
      relay.notifyEvents(roomId);
      chat.notifyEvents(roomId);
      stateChanged();
    },
    onEphemeral: (item) => {
      relay.sendEphemeral(item);
      chat.sendEphemeral(item);
    },
    onError: (error) => log.writeError('run.failed', error),
  });
  const schedules: ScheduleService = new ScheduleService({
    schedules: store.schedules,
    workspaces: store.workspaces,
    roomStore: store.rooms,
    rooms,
    clock: systemClock,
    onChange: () => stateChanged(),
    onError: (error) => log.writeError('schedule.failed', error),
  });

  const notifier = new Notifier({
    devices: store.devices,
    clock: systemClock,
    pendingRequests: () => rooms.pendingRequests(),
    send: (deviceId, notification) => relay.notifyPhone(deviceId, notification),
    onError: (error) => log.writeError('notify.failed', error),
  });

  const desktopNotifier = new DesktopNotifier({ shell, settings: store.settings });

  const requests = createChatRequests({
    pcName,
    store,
    rooms,
    notifier,
    blobs,
    myInfo,
    connectors,
    schedules,
    templates: new TemplateService(store.templates),
    readUsage:
      overrides.readUsage ??
      createClaudeUsageReader(claudeRuntime, paths.scratch, (error) =>
        log.writeError('usage.failed', error),
      ),
    isClaudeReady: () => claude.state.account.status === 'signed_in',
    isBrowserReady: () => browser.isAvailable(),
  });
  /** 방 목록과 PC 상태가 바뀔 때마다 연결된 폰과 이 PC의 화면에 알립니다. */
  const snapshots = new StatePublisher(
    requests.snapshot,
    (snapshot) => {
      relay.sendSnapshot(snapshot);
      chat.sendSnapshot(snapshot);
    },
    (error) => log.writeError('snapshot.failed', error),
  );

  /** 폰과 이 PC의 화면이 같은 규칙을 지나고, 누가 바꿔도 양쪽에 알립니다. */
  const handler = {
    ...requests,
    execute: async (...args: Parameters<typeof requests.execute>) => {
      try {
        return await requests.execute(...args);
      } finally {
        snapshots.changed();
      }
    },
  };
  const ledger = createSqliteRequestLedger(db);
  const chat = new LocalEndpoint({
    deviceId: THIS_PC,
    handler,
    ledger,
    send: sendChat,
    log: ({ event, ...details }) => log.write(event, details),
  });

  const relay = new RelayService({
    pcName: () => pcName.get(),
    encryptionUnavailable: messages.encryptionUnavailable,
    store,
    secrets,
    ledger,
    handler,
    log: log.write,
    onChange: () => publisher.changed(),
    onPhoneOffline: (deviceId) => {
      rooms.watch.leave(deviceId);
      notifier.leave(deviceId);
    },
    ...(overrides.network && { network: overrides.network }),
  });

  const updates = new UpdateService({
    releaseFile: platform.releaseFile,
    version,
    dir: paths.updates,
    client: () => relay.updates,
    rooms,
    shell,
    backUp: () => backUp(db, paths.backups),
    log,
    onChange: () => publisher.changed(),
  });

  const readState = async (): Promise<AppState> =>
    buildAppState({
      app: {
        version,
        pcName: pcName.get(),
        computerName: pcName.computerName,
        platform: platform.id,
        isDevelopment,
      },
      relay: relay.state,
      devices: relay.devices.list(),
      pairing: relay.pairing.state,
      claude: claude.state,
      browser: { installed: browser.isAvailable() },
      connectors: describeConnectors(connectors, store.settings.get()),
      workspaces: await workspaces.list(),
      work: rooms.work(),
      update: updates.state,
      settings: store.settings.get(),
      launchAtLogin: shell.launchAtLogin(),
    });
  const publisher = new StatePublisher(
    readState,
    (state) => {
      const { keepAwakeForSchedules } = state.settings;
      shell.setKeepAwake(
        state.work.running > 0 || (keepAwakeForSchedules && schedules.hasUpcoming()),
      );
      onState(state);
    },
    (error) => log.writeError('state.failed', error),
  );
  const stateChanged = () => {
    publisher.changed();
    snapshots.changed();
  };

  const actions = createAppActions({
    rooms,
    settings: store.settings,
    shell,
    saveLanguage: (language) => saveLanguage(paths.language, language),
    closeOnlyHides: platform.closeOnlyHides,
  });
  const backup = new BackupService({
    db,
    store,
    rooms,
    paths,
    shell,
    clock: systemClock,
    log: log.write,
  });

  return {
    store,
    blobs,
    rooms,
    myInfo,
    schedules,
    relay,
    updates,
    actions,
    handlers: createIpcHandlers({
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
      files: new FileSaver(shell, blobs),
    }),
    chat: {
      receive: (bytes: Uint8Array): void => chat.receive(bytes),
      /** 화면을 새로 불러옵니다. 이전 화면이 보던 브라우저도 그만 찍습니다. */
      reset: (): void => {
        chat.reset();
        rooms.watch.leave(THIS_PC);
      },
    },
    /** 화면의 요청을 처리한 뒤 부릅니다. */
    stateChanged,
    start: async (): Promise<void> => {
      stateChanged();
      blobs
        .removeOldUploads(systemClock.now())
        .catch((error: unknown) => log.writeError('uploads.failed', error));
      // 폰이 연결되기 전에 지난번에 끝내지 못한 작업부터 정리합니다.
      await connectors.start();
      rooms.recover();
      schedules.start();
      updates.start();
      await Promise.all([relay.start(), claude.refresh()]);
    },
    stop: async (): Promise<void> => {
      publisher.stop();
      snapshots.stop();
      chat.close();
      notifier.stop();
      desktopNotifier.stop();
      schedules.stop();
      updates.stop();
      await rooms.stop();
      shell.setKeepAwake(false);
      await browser.stop();
      connectors.close();
      relay.stop();
      await claude.cancelLogin();
      store.close();
    },
  };
}

/** 폰의 방 목록에 보이는 것이 바뀌는 이벤트입니다. 단계마다 목록 전체를 보내지 않습니다. */
function changesRoomList({ type }: RoomEvent): boolean {
  return (
    type === 'message.user' ||
    type === 'message.assistant' ||
    type === 'card.presented' ||
    type === 'run.started' ||
    type === 'run.finished' ||
    type === 'room.renamed' ||
    type === 'request.resolved' ||
    type.endsWith('.requested')
  );
}

export type DesktopApp = ReturnType<typeof bootstrap>;
