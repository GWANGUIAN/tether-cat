import {
  type NotifyResult,
  type PhoneNotification,
  type SecretStore,
  SecretStoreError,
  type Store,
} from '@tethercat/core';
import {
  createDeviceIdentity,
  type DeviceIdentity,
  PcLink,
  type PcLinkHandler,
  type PcLinkOptions,
  registerPc,
  RelayClient,
  RelayRequestError,
  type RelayClientOptions,
  type RequestLedger,
  UpdateClient,
  type UpdateClientOptions,
} from '@tethercat/link';
import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  createAppError,
  type Ephemeral,
  type Snapshot,
} from '@tethercat/protocol';
import type { AppState } from '../../shared/app-state.js';
import type { WriteLog } from '../diagnostic-log.js';
import { loadIdentity, saveIdentity } from './device-identity.js';
import { DeviceService } from './device-service.js';
import { PairingService } from './pairing-service.js';
import type { RelayConnection } from './relay-connection.js';
import { normalizeRelayUrl } from './relay-url.js';

/** 규격이 받는 가장 큰 개수입니다. */
const MAX_BADGE = 99;

export type RelayStatus = AppState['relay']['status'];

export interface RelayServiceOptions {
  pcName: () => string;
  /** 기기 키를 암호화하지 못했을 때 보일 안내 */
  encryptionUnavailable: string;
  store: Store;
  secrets: SecretStore;
  ledger: RequestLedger;
  handler: PcLinkHandler;
  log: WriteLog;
  onChange: () => void;
  /** 폰의 연결이 끊겼습니다. */
  onPhoneOffline: (deviceId: string) => void;
  /** 테스트에서 네트워크 없이 시험할 때 바꿉니다. */
  network?: {
    registerPc: typeof registerPc;
    createClient: (options: RelayClientOptions) => RelayConnection['client'];
    createLink: (options: PcLinkOptions) => RelayConnection['link'];
    createUpdates: (options: UpdateClientOptions) => RelayConnection['updates'];
  };
}

/** PC를 중계 서버에 등록하고 연결을 유지합니다. */
export class RelayService {
  readonly pairing: PairingService;
  readonly devices: DeviceService;
  readonly #options: RelayServiceOptions;
  readonly #network: NonNullable<RelayServiceOptions['network']>;
  #status: RelayStatus = 'unregistered';
  #connection: RelayConnection | undefined;
  #registering = false;

  constructor(options: RelayServiceOptions) {
    this.#options = options;
    this.#network = options.network ?? {
      registerPc,
      createClient: (clientOptions) => new RelayClient(clientOptions),
      createLink: (linkOptions) => new PcLink(linkOptions),
      createUpdates: (updateOptions) => new UpdateClient(updateOptions),
    };
    const { store, log, onChange } = options;
    const connection = () => (this.#status === 'connected' ? this.#connection : undefined);
    this.pairing = new PairingService({ connection, log, onChange });
    this.devices = new DeviceService({ devices: store.devices, connection, log, onChange });
  }

  get state(): { status: RelayStatus; url: string | null } {
    return { status: this.#status, url: this.#options.store.settings.get().relayUrl };
  }

  /** 폰과의 연결이 끊겨 있어도 쓸 수 있습니다. 등록하지 않았으면 `undefined`입니다. */
  get updates(): RelayConnection['updates'] | undefined {
    return this.#connection?.updates;
  }

  /** 폰에 앱을 설치하는 일회용 주소입니다. 저장하거나 기록하지 않습니다. */
  async createInstallLink(): Promise<{ url: string; expiresAt: number }> {
    const { updates } = this;
    if (!updates)
      throw failure(
        'INVALID_INPUT',
        tr('먼저 중계 서버에 등록해 주세요.', 'Register with the relay server first.'),
      );
    return updates.createInstallLink();
  }

  /** 등록한 적이 있으면 연결합니다. */
  async start(): Promise<void> {
    const url = this.#options.store.settings.get().relayUrl;
    if (url === null) return;
    let identity;
    try {
      identity = await loadIdentity(this.#options.secrets);
    } catch (error) {
      this.#logLocked(error);
      this.#setStatus(isUnavailable(error) ? 'secrets_unavailable' : 'locked');
      return;
    }
    if (identity) this.#open(url, identity);
    else this.#setStatus('locked');
  }

  /** 등록 키는 이 호출에서만 쓰고 저장하지 않습니다. */
  async register(input: { url: string; key: string }): Promise<void> {
    const url = normalizeRelayUrl(input.url);
    if (url === undefined) {
      throw failure(
        'INVALID_INPUT',
        tr(
          '중계 서버 주소가 올바르지 않습니다. wss://로 시작합니다.',
          'The relay server address isn’t valid. It starts with wss://.',
        ),
      );
    }
    if (this.#registering)
      throw failure(
        'INVALID_INPUT',
        tr('이미 등록하고 있습니다.', 'Registration is already in progress.'),
      );
    this.#registering = true;
    try {
      const identity = await this.#ensureIdentity();
      await this.#network.registerPc(url, input.key, identity);
      const { settings } = this.#options.store;
      const { relayUrl } = settings.get();
      // 폰은 이전 중계 서버로만 접속하므로 다시 연결해야 합니다.
      if (relayUrl !== null && relayUrl !== url) this.devices.forgetAll();
      settings.update({ relayUrl: url });
      this.#options.log('relay.registered', { deviceId: identity.deviceId });
      this.#open(url, identity);
    } finally {
      this.#registering = false;
    }
  }

  /** 기다리지 않고 바로 다시 연결합니다. 절전에서 깨어났을 때도 부릅니다. */
  async reconnect(): Promise<void> {
    // 거부된 연결은 끝난 상태라 처음부터 다시 시작해야 합니다.
    if (this.#connection && this.#status !== 'rejected') this.#connection.link.reconnectNow();
    else await this.start();
  }

  stop(): void {
    this.#connection?.link.stop();
    this.#connection = undefined;
  }

  /** 이벤트를 저장한 뒤 부릅니다. */
  notifyEvents(roomId: string): void {
    this.#connection?.link.notifyEvents(roomId);
  }

  sendEphemeral(item: Ephemeral): void {
    this.#connection?.link.sendEphemeral(item);
  }

  sendSnapshot(snapshot: Snapshot): void {
    this.#connection?.link.sendSnapshot(snapshot);
  }

  /** 폰에 푸시를 보냅니다. 중계 서버에는 종류와 임의의 ID, 개수만 넘깁니다. */
  async notifyPhone(
    deviceId: string,
    { kind, ref, badge }: PhoneNotification,
  ): Promise<NotifyResult> {
    const { log } = this.#options;
    try {
      const client = this.#status === 'connected' ? this.#connection?.client : undefined;
      if (!client) throw new RelayRequestError('DISCONNECTED');
      await client.requestPush({ to: deviceId, kind, ref, badge: Math.min(badge, MAX_BADGE) });
      log('phone.notified', { deviceId, kind });
      return 'sent';
    } catch (error) {
      if (!(error instanceof RelayRequestError)) throw error;
      log('phone.notify_failed', { deviceId, kind, code: error.code });
      return error.code === 'DISCONNECTED' ? 'retry' : 'unavailable';
    }
  }

  /** 서버에 등록하기 전에 저장합니다. 순서가 바뀌면 등록만 되고 키를 잃을 수 있습니다. */
  async #ensureIdentity(): Promise<DeviceIdentity> {
    const { secrets, pcName } = this.#options;
    try {
      const saved = await loadIdentity(secrets);
      if (saved) return saved;
    } catch (error) {
      if (isUnavailable(error)) throw this.#encryptionUnavailable();
      // 풀 수 없는 키는 되살릴 방법이 없어 새로 만듭니다. 연결했던 폰은 다시 연결해야 합니다.
      this.#logLocked(error);
    }
    const identity = createDeviceIdentity(pcName());
    try {
      await saveIdentity(secrets, identity);
    } catch (error) {
      throw error instanceof SecretStoreError ? this.#encryptionUnavailable() : error;
    }
    this.devices.forgetAll();
    return identity;
  }

  #open(url: string, identity: DeviceIdentity): void {
    this.stop();
    const { ledger, handler, log, onPhoneOffline, pcName } = this.#options;
    const address = { relayUrl: url, pcDeviceId: identity.deviceId, identity };
    const client = this.#network.createClient(address);
    const updates = this.#network.createUpdates(address);
    const link = this.#network.createLink({
      identity,
      pcName,
      connect: client.connect,
      handler,
      ledger,
      findPhone: (id) => this.devices.find(id),
      confirmDigits: this.pairing.confirmDigits,
      onPairingAttempt: this.pairing.finishAttempt,
      register: async (phone) => {
        // 중계 서버가 받아들인 뒤에 저장합니다. 순서가 바뀌면 저장된 폰이 접속하지 못합니다.
        await client.registerPhone(phone);
        this.devices.add(phone);
      },
      onPhoneChange: (deviceId, online) => {
        this.devices.setOnline(deviceId, online);
        if (!online) onPhoneOffline(deviceId);
      },
      onRelayChange: ({ connected, error }) => {
        // 이미 바꾼 이전 연결의 알림은 무시합니다.
        if (this.#connection?.link !== link) return;
        if (error) log('relay.rejected', { code: error.code });
        this.#setStatus(connected ? 'connected' : error ? 'rejected' : 'disconnected');
        if (connected) void this.devices.finishRevoking();
      },
      log: ({ event, ...fields }) => log(event, fields),
    });
    this.#connection = { url, client, link, updates };
    this.#setStatus('connecting');
    link.start();
  }

  #setStatus(status: RelayStatus): void {
    // 다시 시도할 때마다 같은 상태가 오므로 바뀔 때만 기록합니다.
    if (this.#status === status) return;
    this.#status = status;
    this.#options.log('relay.status', { status });
    this.#options.onChange();
  }

  #encryptionUnavailable(): AppErrorException {
    return failure('INTERNAL', this.#options.encryptionUnavailable);
  }

  #logLocked(error: unknown): void {
    const reason = error instanceof SecretStoreError ? error.reason : 'invalid';
    this.#options.log('relay.identity_unreadable', { reason });
  }
}

const isUnavailable = (error: unknown) =>
  error instanceof SecretStoreError && error.reason === 'unavailable';

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}
