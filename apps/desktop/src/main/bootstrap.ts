import { mkdirSync, realpathSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { ClaudeAuth, type ClaudeCli, createClaudeCli } from '@tethercat/agent';
import { WorkspaceService } from '@tethercat/core';
import type { AppState } from '../shared/app-state.js';
import { type Encryption, FileSecretStore } from './adapters/secrets-windows/file-secret-store.js';
import { nodeFolderLookup } from './adapters/node-folder-lookup.js';
import { openDatabase } from './adapters/store-sqlite/database.js';
import { createSqliteRequestLedger } from './adapters/store-sqlite/sqlite-request-ledger.js';
import { createSqliteStore } from './adapters/store-sqlite/sqlite-store.js';
import { buildAppState } from './app-state.js';
import type { DiagnosticLog } from './diagnostic-log.js';
import { createIpcHandlers } from './ipc/handlers.js';
import type { DataPaths } from './paths.js';
import { createPhoneHandler } from './relay/phone-handler.js';
import { RelayService, type RelayServiceOptions } from './relay/relay-service.js';
import type { DesktopShell } from './shell/desktop-shell.js';
import { StatePublisher } from './state-publisher.js';

export interface BootstrapOptions {
  version: string;
  paths: DataPaths;
  log: DiagnosticLog;
  /** 공식 Claude 실행 파일의 위치 */
  claudeExecutable: string;
  encryption: Encryption;
  shell: DesktopShell;
  onState: (state: AppState) => void;
  /** 테스트에서만 바꿉니다. */
  overrides?: { claudeCli?: ClaudeCli; network?: RelayServiceOptions['network'] };
}

/** 포트에 실제 구현을 연결합니다. 업무 규칙은 `core`와 각 서비스에 둡니다. */
export function bootstrap({
  version,
  paths,
  log,
  claudeExecutable,
  encryption,
  shell,
  onState,
  overrides = {},
}: BootstrapOptions) {
  mkdirSync(paths.claude, { recursive: true });
  const pcName = hostname();
  const db = openDatabase({ file: paths.database, backupDir: paths.backups });
  const store = createSqliteStore(db);

  const claude = new ClaudeAuth({
    cli:
      overrides.claudeCli ??
      createClaudeCli({ executable: claudeExecutable, configDir: paths.claude }),
    onChange: ({ account, login }) => {
      // 계정 정보는 남기지 않습니다.
      log.write('claude.state', {
        account: account.status,
        login: login.phase === 'ended' ? login.result : login.phase,
      });
      publisher.changed();
    },
  });

  const workspaces = new WorkspaceService(store.workspaces, nodeFolderLookup, {
    windows: realpathSync(process.env['SystemRoot'] ?? 'C:\\Windows'),
    home: realpathSync(homedir()),
    data: realpathSync(paths.root),
  });

  const relay = new RelayService({
    pcName,
    store,
    secrets: new FileSecretStore(paths.secrets, encryption),
    ledger: createSqliteRequestLedger(db),
    handler: createPhoneHandler({
      pcName,
      store,
      isClaudeReady: () => claude.state.account.status === 'signed_in',
    }),
    log: log.write,
    onChange: () => publisher.changed(),
    ...(overrides.network && { network: overrides.network }),
  });

  const readState = async (): Promise<AppState> =>
    buildAppState({
      app: { version, pcName },
      relay: relay.state,
      claude: claude.state,
      workspaces: await workspaces.list(),
      settings: store.settings.get(),
      launchAtLogin: shell.launchAtLogin(),
    });
  const publisher = new StatePublisher(readState, onState, (error) =>
    log.writeError('state.failed', error),
  );

  return {
    store,
    relay,
    handlers: createIpcHandlers({ store, workspaces, relay, claude, log, shell, readState }),
    /** 화면의 요청을 처리한 뒤 부릅니다. */
    stateChanged: publisher.changed,
    start: async (): Promise<void> => {
      await Promise.all([relay.start(), claude.refresh()]);
    },
    stop: async (): Promise<void> => {
      publisher.stop();
      relay.stop();
      await claude.cancelLogin();
      store.close();
    },
  };
}

export type DesktopApp = ReturnType<typeof bootstrap>;
