import { randomBytes } from 'node:crypto';
import type {
  AgentTool,
  ClaudeConnector,
  ClaudeConnectorDirectory,
  ConnectorPort,
  ConnectorSession,
  CustomConnector,
  HostedConnector,
  SavedConnector,
  SecretStore,
  SettingsStore,
} from '@tethercat/core';
import { plural, tr } from '@tethercat/i18n';
import {
  AppErrorException,
  type ApprovalDevice,
  type ConnectorLink,
  type ConnectorSummary,
  type ConnectorTestResult,
  createAppError,
} from '@tethercat/protocol';
import { catalog as defaultCatalog } from './catalog/index.js';
import type { CatalogEntry, DeviceSetup, ManualClient, OAuthSetup } from './catalog/types.js';
import { type Entry, type EntryMethod, fromCustom } from './entry.js';
import { connectServer, type ServerConnection } from './mcp/connect-server.js';
import { toAgentTools } from './mcp/remote-tools.js';
import { ClientStore } from './oauth/client-store.js';
import type { OAuthClient } from './oauth/grant.js';
import { GrantKeeper } from './oauth/grant-keeper.js';
import { logInWithCode } from './oauth/device-login.js';
import { logIn } from './oauth/log-in.js';
import { type LoginAnswer, type LoginCallback, LoginError } from './oauth/login-callback.js';
import { revoke } from './oauth/revoke.js';
import { isSecureUrl } from './oauth/secure-fetch.js';
import { inspectCall } from './policy/inspect-call.js';
import { type Approval, signInOf, summarize } from './summarize.js';
import { watchConnector, type WatchConnectorOptions } from './watch-connector.js';

/** SDK가 로그인하지 않은 커넥터에 붙이는 도구입니다. 로그인은 연동 화면에서만 합니다. */
const LOGIN_TOOL = /^(authenticate|complete_authentication)$/;

export interface ConnectorServiceOptions {
  settings: SettingsStore;
  secrets: SecretStore;
  /** 사용자가 claude.ai에 연결해 둔 커넥터를 찾고, 없으면 연결할 화면을 만듭니다. */
  directory: ClaudeConnectorDirectory;
  /** PC의 기본 브라우저로 엽니다. */
  openBrowser: (url: string) => Promise<void>;
  /** PC의 화면이 잠겨 있으면 브라우저를 열어도 보이지 않습니다. */
  isScreenLocked?: () => boolean;
  /** 목록이나 상태가 바뀌었습니다. */
  onChange: () => void;
  onError: (error: unknown) => void;
  catalog?: readonly CatalogEntry[];
  /** 테스트에서만 바꿉니다. */
  watch?: Pick<WatchConnectorOptions, 'intervalMs' | 'timeoutMs'>;
}

/** 저장하지 않는 상태입니다. */
interface Activity {
  connecting?: AbortController;
  /** 열어야 하는 승인 화면입니다. 주소와 코드는 `approvalLink`와 `userCode`로만 내보냅니다. */
  approval?: Approval & {
    url: string;
    check?: () => Promise<boolean>;
    /** 서비스의 화면에 넣을 코드입니다. */
    code?: string;
    /** 폰이 받은 답을 기다립니다. */
    callback?: Pick<LoginCallback, 'state' | 'receive'>;
  };
  /** 마지막으로 실패한 이유입니다. */
  problem?: string;
}

export interface ManualClientView extends ManualClient {
  isRegistered: boolean;
  /** 이 앱으로 로그인하는 연동입니다. */
  connectorIds: string[];
}

/** 연동의 목록, 연결, 해제와 작업에 줄 도구를 맡습니다. 토큰은 `GrantKeeper`만 다룹니다. */
export class ConnectorService implements ConnectorPort {
  readonly #options: ConnectorServiceOptions;
  readonly #catalog: readonly CatalogEntry[];
  readonly #clients: ClientStore;
  readonly #activity = new Map<string, Activity>();
  readonly #keepers = new Map<string, GrantKeeper>();

  constructor(options: ConnectorServiceOptions) {
    this.#options = options;
    this.#catalog = options.catalog ?? defaultCatalog;
    this.#clients = new ClientStore(options.secrets);
  }

  /** 등록해 둔 앱을 불러옵니다. */
  async start(): Promise<void> {
    await this.#clients
      .load(this.#manualClients().map(({ group }) => group))
      .catch(this.#options.onError);
    this.#options.onChange();
  }

  list(): ConnectorSummary[] {
    return this.#entries().map((entry) => {
      const activity = this.#activity.get(entry.id);
      return summarize(entry, {
        saved: this.#saved(entry.id),
        isConnecting: activity?.connecting !== undefined,
        approval: activity?.approval,
        problem: activity?.problem,
        isReady: (method) => this.#missingClient(method) === undefined,
      });
    });
  }

  /** 서비스에 직접 등록해야 쓸 수 있는 앱입니다. PC 화면에만 보입니다. */
  clients(): ManualClientView[] {
    return this.#manualClients().map((client) => ({
      ...client,
      isRegistered: this.#clients.has(client.group),
      connectorIds: this.#catalog
        .filter(({ methods }) => methods.some((method) => clientOf(method)?.group === client.group))
        .map(({ id }) => id),
    }));
  }

  async setClient(group: string, client: { id: string; secret: string }): Promise<void> {
    if (!this.#manualClients().some((candidate) => candidate.group === group)) throw notFound();
    await this.#clients.set(group, {
      client_id: client.id,
      ...(client.secret !== '' && { client_secret: client.secret }),
    });
    this.#options.onChange();
  }

  async connect(
    connectorId: string,
    methodId?: string,
    openOn: ApprovalDevice = 'pc',
  ): Promise<void> {
    const entry = this.#find(connectorId);
    const method =
      methodId === undefined
        ? entry.methods[0]
        : entry.methods.find(({ kind }) => kind === methodId);
    if (!method) throw notFound();
    if (openOn === 'phone' && method.kind !== 'claude-ai' && signInOf(method) === undefined) {
      throw new AppErrorException(
        createAppError(
          'INVALID_INPUT',
          tr(
            '이 방식은 PC의 브라우저에서만 연결할 수 있습니다.',
            'This method only works in the browser on your PC.',
          ),
        ),
      );
    }
    const missing = this.#missingClient(method);
    if (missing) {
      throw new AppErrorException(
        createAppError(
          'INVALID_INPUT',
          tr(
            `PC의 연동 화면에서 ${missing.name}부터 먼저 등록해 주세요.`,
            `First register ${missing.name} on the Connectors screen on your PC.`,
          ),
        ),
      );
    }
    this.#activity.get(connectorId)?.connecting?.abort();
    const connecting = new AbortController();
    this.#activity.set(connectorId, { connecting });
    this.#options.onChange();
    // 로그인은 몇 분이 걸릴 수 있어 기다리지 않습니다. 결과는 상태로 알립니다.
    void this.#finishConnecting(entry, method, openOn, connecting);
  }

  approvalLink(connectorId: string): ConnectorLink {
    const approval = this.#activity.get(connectorId)?.approval;
    if (approval?.openOn !== 'phone') throw noApproval();
    const { url, code, callback } = approval;
    return {
      url,
      ...(code !== undefined && { code }),
      ...(callback && { state: callback.state }),
    };
  }

  /** PC 화면에 보일 코드입니다. 상태에는 넣지 않습니다. */
  userCode(connectorId: string): string {
    const code = this.#activity.get(connectorId)?.approval?.code;
    if (code === undefined) throw noApproval();
    return code;
  }

  /** 폰의 브라우저에서 승인하고 돌아온 답입니다. 시작한 로그인의 답이 아니면 쓰지 않습니다. */
  finishLogin(connectorId: string, answer: LoginAnswer): void {
    const callback = this.#activity.get(connectorId)?.approval?.callback;
    if (!callback || callback.receive(answer) === 'ignored') throw noApproval();
  }

  /** PC의 브라우저가 뒤에 가려졌거나 닫혔을 때 같은 화면을 다시 엽니다. */
  async reopenBrowser(connectorId: string): Promise<void> {
    const approval = this.#activity.get(connectorId)?.approval;
    // 폰으로 돌아가는 화면을 PC에서 열면 로그인을 끝낼 수 없습니다.
    if (!approval || approval.callback) throw noApproval();
    await this.#options.openBrowser(approval.url);
  }

  async check(connectorId: string): Promise<void> {
    const entry = this.#find(connectorId);
    const approval = this.#activity.get(connectorId)?.approval;
    // 그사이 연결됐거나 그만뒀습니다. 상태는 목록으로 알 수 있습니다.
    if (!approval?.check || (await approval.check())) return;
    throw notInAccount(entry, approval.account);
  }

  async disconnect(connectorId: string): Promise<void> {
    const entry = this.#find(connectorId);
    this.#activity.get(connectorId)?.connecting?.abort();
    this.#activity.delete(connectorId);
    const saved = this.#saved(connectorId);
    this.#save(connectorId, undefined);
    try {
      await this.#forgetGrant(entry, saved);
    } finally {
      this.#options.onChange();
    }
  }

  async test(connectorId: string): Promise<ConnectorTestResult> {
    const entry = this.#find(connectorId);
    const saved = this.#saved(connectorId);
    if (!saved)
      return { ok: false, message: tr('아직 연결하지 않았습니다.', 'It isn’t connected yet.') };
    try {
      if (saved.method === 'claude-ai') return await this.#testClaude(entry, saved);
      const session = await this.#openDirect(entry, saved);
      const count = session.tools.length;
      await session.close();
      this.#clearProblem(connectorId);
      return {
        ok: true,
        message: tr(
          `연결됐습니다. 도구 ${count}개를 쓸 수 있습니다.`,
          `Connected. ${plural(count, 'tool')} available.`,
        ),
      };
    } catch (error) {
      return { ok: false, message: this.#explain(entry, error) };
    }
  }

  async open(connectorIds: readonly string[]): Promise<ConnectorSession> {
    const tools: AgentTool[] = [];
    const hosted: HostedConnector[] = [];
    const unavailable: { name: string; reason: string }[] = [];
    const closers: (() => Promise<void>)[] = [];
    const chosen = this.#entries().filter(({ id }) => connectorIds.includes(id));
    await Promise.all(
      chosen.map(async (entry) => {
        const saved = this.#saved(entry.id);
        if (!saved || saved.needsLogin) {
          const reason = saved ? '로그인이 풀려' : '연결하지 않아';
          unavailable.push({
            name: entry.name,
            reason: `${reason} 쓸 수 없습니다. 연동 화면에서 연결해야 합니다.`,
          });
          return;
        }
        if (saved.method === 'claude-ai') {
          if (saved.claude) hosted.push(this.#toHosted(entry, saved.claude));
          return;
        }
        try {
          const session = await this.#openDirect(entry, saved);
          tools.push(...session.tools);
          closers.push(session.close);
        } catch (error) {
          unavailable.push({ name: entry.name, reason: this.#explain(entry, error) });
        }
      }),
    );
    return {
      tools,
      hosted,
      unavailable,
      close: async () => {
        await Promise.all(closers.map((close) => close().catch(this.#options.onError)));
      },
    };
  }

  /** PC에서만 부릅니다. 로컬 명령은 사용자가 명령을 보고 허용한 뒤에 넘깁니다. */
  async addCustom(connector: Omit<CustomConnector, 'id'>): Promise<string> {
    const { target } = connector;
    if (
      target.kind === 'remote' &&
      !(URL.canParse(target.url) && isSecureUrl(new URL(target.url)) && !hasCredentials(target.url))
    ) {
      throw new AppErrorException(
        createAppError(
          'INVALID_INPUT',
          tr('https로 시작하는 주소를 넣어 주세요.', 'Enter an address that starts with https.'),
        ),
      );
    }
    const id = `custom-${randomBytes(6).toString('hex')}`;
    const { settings } = this.#options;
    settings.update({
      customConnectors: [...settings.get().customConnectors, { ...connector, id }],
    });
    await this.connect(id);
    return id;
  }

  async removeCustom(connectorId: string): Promise<void> {
    const { settings } = this.#options;
    await this.disconnect(connectorId);
    settings.update({
      customConnectors: settings.get().customConnectors.filter(({ id }) => id !== connectorId),
    });
    this.#options.onChange();
  }

  /** 기다리던 로그인을 그만둡니다. */
  close(): void {
    for (const { connecting } of this.#activity.values()) connecting?.abort();
  }

  async #finishConnecting(
    entry: Entry,
    method: EntryMethod,
    openOn: ApprovalDevice,
    connecting: AbortController,
  ): Promise<void> {
    const { id } = entry;
    let problem: string | undefined;
    try {
      const saved = await this.#establish(entry, method, openOn, connecting);
      if (!connecting.signal.aborted) this.#save(id, { id, ...saved });
    } catch (error) {
      problem = this.#explain(entry, error);
    }
    // 그사이 다시 누르거나 해제했으면 그쪽의 상태가 맞습니다.
    if (this.#activity.get(id)?.connecting !== connecting) return;
    this.#activity.set(id, problem === undefined ? {} : { problem });
    this.#options.onChange();
  }

  async #establish(
    entry: Entry,
    method: EntryMethod,
    openOn: ApprovalDevice,
    connecting: AbortController,
  ): Promise<Omit<SavedConnector, 'id'>> {
    switch (method.kind) {
      case 'claude-ai':
        return {
          method: 'claude-ai',
          claude: await this.#connectClaude(entry, method, openOn, connecting),
        };
      case 'local': {
        const connection = await connectServer(method);
        await connection.close();
        return { method: 'local' };
      }
      case 'remote-mcp': {
        const { url, oauth, device } = method;
        if (device) {
          await this.#logInWithCode(entry, device, openOn, connecting);
          return { method: 'remote-mcp' };
        }
        if (!oauth && !(await needsLogin(url))) return { method: 'remote-mcp' };
        return {
          method: 'remote-mcp',
          ...(await this.#logIn(entry, url, oauth ?? {}, openOn, connecting)),
        };
      }
      case 'builtin':
        return {
          method: 'builtin',
          ...(await this.#logIn(entry, method.origins[0] ?? '', method.oauth, openOn, connecting)),
        };
    }
  }

  async #logInWithCode(
    entry: Entry,
    setup: DeviceSetup,
    openOn: ApprovalDevice,
    connecting: AbortController,
  ): Promise<void> {
    const { signal } = connecting;
    const grant = await logInWithCode({
      setup,
      show: (request) => this.#offer(entry, connecting, { ...request, openOn, signIn: 'code' }),
      signal,
    });
    if (signal.aborted) throw new LoginError('cancelled');
    await this.#keeper(entry, []).save(grant);
  }

  async #logIn(
    entry: Entry,
    url: string,
    setup: OAuthSetup,
    openOn: ApprovalDevice,
    connecting: AbortController,
  ) {
    const { signal } = connecting;
    const client: OAuthClient | undefined = setup.client && this.#clients.get(setup.client.group);
    const { grant, account } = await logIn({
      resource: new URL(url),
      setup,
      client,
      returnTo: openOn === 'phone' ? 'app' : 'pc',
      openBrowser: (link, callback) =>
        this.#offer(entry, connecting, {
          url: link,
          openOn,
          ...(openOn === 'phone' && { signIn: 'redirect', callback }),
        }),
      signal,
    });
    if (signal.aborted) throw new LoginError('cancelled');
    await this.#keeper(entry, []).save(grant);
    return account === undefined ? {} : { account };
  }

  /** 이미 연결한 커넥터가 있으면 그대로 쓰고, 없으면 승인 화면을 연 뒤 연결될 때까지 기다립니다. */
  async #connectClaude(
    entry: Entry,
    { url, directory: listed }: Extract<EntryMethod, { kind: 'claude-ai' }>,
    openOn: ApprovalDevice,
    connecting: AbortController,
  ) {
    const { directory, onError, watch } = this.#options;
    const { host } = new URL(url);
    const find = async () =>
      (await directory.list()).find(
        (connector) => URL.canParse(connector.url) && new URL(connector.url).host === host,
      );
    const findConnected = async () => {
      const connector = await find();
      return connector?.status === 'connected' ? connector : undefined;
    };

    const existing = await find();
    if (existing?.status === 'connected') return toSaved(existing);
    const { signedIn, email } = await directory.account();
    if (!signedIn) {
      throw new AppErrorException(
        createAppError(
          'CLAUDE_LOGIN_REQUIRED',
          tr(
            'PC에서 Claude에 로그인한 뒤 다시 연결해 주세요.',
            'Sign in to Claude on your PC, then connect again.',
          ),
        ),
      );
    }
    const account = email === undefined ? undefined : maskEmail(email);
    const link = await directory.approvalLink({
      name: toCommandName(entry),
      url,
      ...(listed !== undefined && { directory: listed }),
      ...(existing && { added: existing.name }),
    });
    if (link === undefined) {
      // 처음 확인한 뒤에 연결됐습니다.
      const connector = await findConnected();
      if (connector) return toSaved(connector);
      throw notInAccount(entry, account);
    }
    const { found, check, stop } = watchConnector({
      ...watch,
      find: findConnected,
      signal: connecting.signal,
      onError,
    });
    const offered = this.#offer(entry, connecting, {
      url: link,
      openOn,
      check,
      ...(account !== undefined && { account }),
    });
    try {
      const [connector] = await Promise.all([found, offered]);
      return toSaved(connector);
    } catch (error) {
      if (error instanceof LoginError && error.reason === 'timeout') {
        throw notInAccount(entry, account);
      }
      throw error;
    } finally {
      stop();
    }
  }

  /** 승인 화면을 PC에서 열거나, 폰이 열 수 있게 준비합니다. */
  async #offer(
    { id }: Entry,
    connecting: AbortController,
    approval: NonNullable<Activity['approval']>,
  ): Promise<void> {
    // 그사이 다시 누르거나 해제했으면 열지 않습니다.
    if (connecting.signal.aborted) throw new LoginError('cancelled');
    const { openBrowser, isScreenLocked, onChange } = this.#options;
    const isLocked = approval.openOn === 'pc' && (isScreenLocked?.() ?? false);
    this.#activity.set(id, {
      connecting,
      approval: { ...approval, ...(isLocked && { locked: true }) },
    });
    onChange();
    if (approval.openOn === 'pc') await openBrowser(approval.url);
  }

  async #testClaude(entry: Entry, saved: SavedConnector): Promise<ConnectorTestResult> {
    const found = (await this.#options.directory.list()).find(({ id }) => id === saved.claude?.id);
    const isConnected = found?.status === 'connected';
    if (found?.status !== 'error') this.#setNeedsLogin(entry.id, !isConnected);
    return isConnected
      ? { ok: true, message: tr('claude.ai에 연결돼 있습니다.', 'Connected on claude.ai.') }
      : {
          ok: false,
          message:
            found?.status === 'error'
              ? tr(
                  '지금은 연결할 수 없습니다. 잠시 뒤 다시 해 보세요.',
                  'Can’t connect right now. Please try again shortly.',
                )
              : tr(
                  'claude.ai에서 연결이 풀렸습니다. 다시 연결해 주세요.',
                  'The connection on claude.ai was removed. Please connect again.',
                ),
        };
  }

  /** 앱이 직접 연결하는 연동의 도구를 준비합니다. */
  async #openDirect(
    entry: Entry,
    saved: SavedConnector,
  ): Promise<{ tools: AgentTool[]; close: () => Promise<void> }> {
    const method = entry.methods.find(({ kind }) => kind === saved.method);
    if (!method || method.kind === 'claude-ai') throw notFound();
    if (method.kind === 'builtin') {
      const { fetch } = this.#keeper(entry, method.origins);
      return { tools: method.createTools(fetch), close: async () => {} };
    }
    let connection: ServerConnection;
    if (method.kind === 'local') {
      connection = await connectServer(method);
    } else {
      const keeper = this.#keeper(entry, [new URL(method.url).origin]);
      const isPublic = !method.oauth && (await keeper.load()) === undefined;
      connection = await connectServer({
        kind: 'remote',
        url: method.url,
        ...(method.headers && { headers: method.headers }),
        fetch: isPublic
          ? publicFetch(() => this.#setNeedsLogin(entry.id, true), entry.name)
          : keeper.fetch,
      });
    }
    return {
      tools: toAgentTools(toKey(entry.id), entry, connection),
      close: () => connection.close(),
    };
  }

  #toHosted(entry: Entry, { id, url }: { id: string; url: string }): HostedConnector {
    return {
      key: toKey(entry.id),
      server: { id, url },
      inspect: (tool, input) => {
        const call = inspectCall(entry, tool, input);
        return LOGIN_TOOL.test(tool)
          ? {
              ...call,
              refusal: tr(
                '로그인은 사용자가 연동 화면에서 직접 해야 합니다.',
                'You need to sign in yourself on the Connectors screen.',
              ),
            }
          : call;
      },
      onStatus: (status) => {
        if (status !== 'error') this.#setNeedsLogin(entry.id, status === 'auth_required');
      },
    };
  }

  /** 토큰을 동시에 갱신하지 않도록 연동마다 하나만 만듭니다. */
  #keeper(entry: Entry, origins: readonly string[]): GrantKeeper {
    const key = `${entry.id} ${origins.join(' ')}`;
    const existing = this.#keepers.get(key);
    if (existing) return existing;
    const keeper = new GrantKeeper({
      secretName: `connector-${entry.id}`,
      secrets: this.#options.secrets,
      origins,
      name: entry.name,
      onLoginRequired: () => this.#setNeedsLogin(entry.id, true),
    });
    this.#keepers.set(key, keeper);
    return keeper;
  }

  async #forgetGrant(entry: Entry, saved: SavedConnector | undefined): Promise<void> {
    const keeper = this.#keeper(entry, []);
    const grant = await keeper.load().catch(this.#options.onError);
    await keeper.clear();
    if (!grant || !saved) return;
    // 구글은 토큰 하나를 버리면 같은 앱으로 받은 권한을 모두 거둡니다. 남은 연동이 있으면 두지 않고
    // 이 PC의 토큰만 지웁니다.
    const group = groupOf(entry, saved);
    const isShared =
      group !== undefined &&
      this.#entries().some((other) => {
        const otherSaved = this.#saved(other.id);
        return otherSaved !== undefined && groupOf(other, otherSaved) === group;
      });
    if (!isShared) await revoke(grant);
  }

  #explain(entry: Entry, error: unknown): string {
    if (error instanceof AppErrorException) return error.appError.message;
    if (error instanceof LoginError) {
      switch (error.reason) {
        case 'denied':
          return tr(
            '로그인 화면에서 허용하지 않았습니다.',
            'Access wasn’t allowed on the sign-in page.',
          );
        case 'timeout':
          return tr(
            '5분 안에 로그인하지 않아 그만뒀습니다.',
            'Stopped because sign-in took longer than 5 minutes.',
          );
        case 'expired':
          return tr(
            '시간 안에 코드를 넣지 않아 그만뒀습니다. 다시 연결하면 새 코드가 나옵니다.',
            'Stopped because the code wasn’t entered in time. Connect again to get a new code.',
          );
        case 'cancelled':
          return tr('연결을 취소했습니다.', 'The connection was canceled.');
        case 'failed':
          return tr(
            '로그인하지 못했습니다. 다시 해 보세요.',
            'Couldn’t sign in. Please try again.',
          );
      }
    }
    this.#options.onError(new Error(`connector failed: ${entry.id} (${errorName(error)})`));
    return tr(
      `${entry.name}에 연결하지 못했습니다. 잠시 뒤 다시 해 보세요.`,
      `Couldn’t connect to ${entry.name}. Please try again shortly.`,
    );
  }

  #entries(): Entry[] {
    return [
      ...this.#catalog,
      ...this.#options.settings.get().customConnectors.map((custom) => fromCustom(custom)),
    ];
  }

  #find(connectorId: string): Entry {
    const entry = this.#entries().find(({ id }) => id === connectorId);
    if (!entry) throw notFound();
    return entry;
  }

  #manualClients(): ManualClient[] {
    const clients = this.#catalog.flatMap(({ methods }) =>
      methods.flatMap((method) => clientOf(method) ?? []),
    );
    return [...new Map(clients.map((client) => [client.group, client])).values()];
  }

  #missingClient(method: EntryMethod): ManualClient | undefined {
    const client = clientOf(method);
    return client && !this.#clients.has(client.group) ? client : undefined;
  }

  #saved(connectorId: string): SavedConnector | undefined {
    return this.#options.settings.get().connectors.find(({ id }) => id === connectorId);
  }

  #save(connectorId: string, saved: SavedConnector | undefined): void {
    const { settings } = this.#options;
    settings.update({
      connectors: [
        ...settings.get().connectors.filter(({ id }) => id !== connectorId),
        ...(saved ? [saved] : []),
      ],
    });
  }

  #setNeedsLogin(connectorId: string, isRequired: boolean): void {
    const saved = this.#saved(connectorId);
    if (!saved || (saved.needsLogin ?? false) === isRequired) return;
    const { needsLogin: _previous, ...rest } = saved;
    this.#save(connectorId, isRequired ? { ...rest, needsLogin: true } : rest);
    this.#options.onChange();
  }

  #clearProblem(connectorId: string): void {
    if (this.#activity.get(connectorId)?.problem === undefined) return;
    this.#activity.delete(connectorId);
    this.#options.onChange();
  }
}

const hasCredentials = (url: string) => {
  const { username, password } = new URL(url);
  return username !== '' || password !== '';
};

const toKey = (connectorId: string) => connectorId.replaceAll('-', '_');

const clientOf = (method: EntryMethod): ManualClient | undefined =>
  'oauth' in method ? method.oauth?.client : undefined;

const groupOf = ({ methods }: Entry, saved: SavedConnector): string | undefined => {
  const method = methods.find(({ kind }) => kind === saved.method);
  return method && clientOf(method)?.group;
};

const toSaved = ({ id, url, name }: ClaudeConnector) => ({ id, url, name });

/** 명령에는 영문 이름을 넘깁니다. 화면에 보일 이름은 claude.ai가 정합니다. */
const toCommandName = ({ id, name }: Entry): string =>
  /^[\w .-]+$/.test(name) ? name.toLowerCase().replaceAll(' ', '-') : id;

/** 어느 계정인지 알아볼 만큼만 보여 줍니다. */
export const maskEmail = (email: string): string =>
  email.replace(/^(.{1,2})[^@]*/u, (_all, start: string) => `${start}***`);

const notInAccount = ({ name }: Entry, account: string | undefined) =>
  new AppErrorException(
    createAppError(
      'CONNECTOR_NOT_FOUND_IN_ACCOUNT',
      tr(
        `PC의 Claude 계정에서 ${name} 연결을 찾지 못했어요. 승인을 마쳤는지, 브라우저의 Claude 계정이 ${account ?? 'PC와 같은 계정'}인지 확인해 주세요.`,
        `Couldn’t find a ${name} connection in your PC’s Claude account. Check that you finished approving it and that your browser is signed in as ${account ?? 'the same account as your PC'}.`,
      ),
    ),
  );

const noApproval = () =>
  new AppErrorException(
    createAppError(
      'REQUEST_EXPIRED',
      tr(
        '열어 둔 승인 화면이 없습니다. 연결을 다시 눌러 주세요.',
        'There’s no approval page open. Click Connect again.',
      ),
    ),
  );

const notFound = () =>
  new AppErrorException(
    createAppError('NOT_FOUND', tr('연동을 찾을 수 없습니다.', 'Couldn’t find the connector.')),
  );

/** 오류 원문에는 토큰이나 메일 내용이 섞일 수 있어 종류만 기록합니다. */
const errorName = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** 로그인 없이 쓰는 서버입니다. 도중에 로그인을 요구하면 다시 연결하게 합니다. */
const publicFetch =
  (onLoginRequired: () => void, name: string): typeof fetch =>
  async (url, init) => {
    const response = await fetch(url, { ...init, redirect: 'error' });
    if (response.status !== 401) return response;
    onLoginRequired();
    throw new AppErrorException(
      createAppError(
        'CONNECTOR_AUTH_REQUIRED',
        tr(`${name}에 로그인해야 합니다.`, `You need to sign in to ${name}.`),
      ),
    );
  };

async function needsLogin(url: string): Promise<boolean> {
  let isRequired = false;
  try {
    const connection = await connectServer({
      kind: 'remote',
      url,
      fetch: publicFetch(() => {
        isRequired = true;
      }, ''),
    });
    await connection.close();
  } catch (error) {
    if (!isRequired) throw error;
  }
  return isRequired;
}
