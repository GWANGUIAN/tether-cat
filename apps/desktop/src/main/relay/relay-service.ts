import { type SecretStore, SecretStoreError, type Store } from '@tethercat/core';
import {
  createDeviceIdentity,
  type DeviceIdentity,
  PcLink,
  type PcLinkHandler,
  type PcLinkOptions,
  registerPc,
  RelayClient,
  type RequestLedger,
} from '@tethercat/link';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { WriteLog } from '../diagnostic-log.js';
import { loadIdentity, saveIdentity } from './device-identity.js';
import { normalizeRelayUrl } from './relay-url.js';

export type RelayStatus =
  'unregistered' | 'locked' | 'connecting' | 'connected' | 'disconnected' | 'rejected';

export interface RelayServiceOptions {
  pcName: string;
  store: Store;
  secrets: SecretStore;
  ledger: RequestLedger;
  handler: PcLinkHandler;
  log: WriteLog;
  onChange: () => void;
  /** 테스트에서 네트워크 없이 시험할 때 바꿉니다. */
  network?: {
    registerPc: typeof registerPc;
    createLink: (options: PcLinkOptions) => Pick<PcLink, 'start' | 'stop' | 'reconnectNow'>;
  };
}

/** PC를 중계 서버에 등록하고 연결을 유지합니다. */
export class RelayService {
  readonly #options: RelayServiceOptions;
  readonly #network: NonNullable<RelayServiceOptions['network']>;
  #status: RelayStatus = 'unregistered';
  #link: Pick<PcLink, 'start' | 'stop' | 'reconnectNow'> | undefined;
  #registering = false;

  constructor(options: RelayServiceOptions) {
    this.#options = options;
    this.#network = options.network ?? {
      registerPc,
      createLink: (linkOptions) => new PcLink(linkOptions),
    };
  }

  get state(): { status: RelayStatus; url: string | null } {
    return { status: this.#status, url: this.#options.store.settings.get().relayUrl };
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
      this.#setStatus('locked');
      return;
    }
    if (identity) this.#open(url, identity);
    else this.#setStatus('locked');
  }

  /** 등록 키는 이 호출에서만 쓰고 저장하지 않습니다. */
  async register(input: { url: string; key: string }): Promise<void> {
    const url = normalizeRelayUrl(input.url);
    if (url === undefined) {
      throw failure('INVALID_INPUT', '중계 서버 주소가 올바르지 않습니다. wss://로 시작합니다.');
    }
    if (this.#registering) throw failure('INVALID_INPUT', '이미 등록하고 있습니다.');
    this.#registering = true;
    try {
      const identity = await this.#ensureIdentity();
      await this.#network.registerPc(url, input.key, identity);
      this.#options.store.settings.update({ relayUrl: url });
      this.#options.log('relay.registered', { deviceId: identity.deviceId });
      this.#open(url, identity);
    } finally {
      this.#registering = false;
    }
  }

  /** 기다리지 않고 바로 다시 연결합니다. 절전에서 깨어났을 때도 부릅니다. */
  async reconnect(): Promise<void> {
    // 거부된 연결은 끝난 상태라 처음부터 다시 시작해야 합니다.
    if (this.#link && this.#status !== 'rejected') this.#link.reconnectNow();
    else await this.start();
  }

  stop(): void {
    this.#link?.stop();
    this.#link = undefined;
  }

  /** 서버에 등록하기 전에 저장합니다. 순서가 바뀌면 등록만 되고 키를 잃을 수 있습니다. */
  async #ensureIdentity(): Promise<DeviceIdentity> {
    const { secrets, pcName } = this.#options;
    try {
      const saved = await loadIdentity(secrets);
      if (saved) return saved;
    } catch (error) {
      if (error instanceof SecretStoreError && error.reason === 'unavailable') {
        throw encryptionUnavailable();
      }
      // 풀 수 없는 키는 되살릴 방법이 없어 새로 만듭니다. 연결했던 폰은 다시 연결해야 합니다.
      this.#logLocked(error);
    }
    const identity = createDeviceIdentity(pcName);
    try {
      await saveIdentity(secrets, identity);
    } catch (error) {
      throw error instanceof SecretStoreError ? encryptionUnavailable() : error;
    }
    return identity;
  }

  #open(url: string, identity: DeviceIdentity): void {
    this.stop();
    const { store, ledger, handler, log } = this.#options;
    const client = new RelayClient({ relayUrl: url, pcDeviceId: identity.deviceId, identity });
    const link = this.#network.createLink({
      identity,
      connect: client.connect,
      handler,
      ledger,
      findPhone: (id) => {
        const device = store.devices.get(id);
        return device && { ...device, deviceId: device.id };
      },
      // 폰 연결 화면은 S08에서 만듭니다. 그 전에는 새 폰을 받지 않습니다.
      confirmDigits: async () => false,
      register: async (phone) => {
        // 중계 서버가 받아들인 뒤에 저장합니다. 순서가 바뀌면 저장된 폰이 접속하지 못합니다.
        await client.registerPhone(phone);
        store.devices.save({
          id: phone.deviceId,
          name: phone.name,
          linkPublicKey: phone.linkPublicKey,
          signingPublicKey: phone.signingPublicKey,
          pairedAt: Date.now(),
        });
      },
      onPhoneChange: (deviceId, online) => log('phone.presence', { deviceId, online }),
      onRelayChange: ({ connected, error }) => {
        // 이미 바꾼 이전 연결의 알림은 무시합니다.
        if (this.#link !== link) return;
        if (error) log('relay.rejected', { code: error.code });
        this.#setStatus(connected ? 'connected' : error ? 'rejected' : 'disconnected');
      },
      log: ({ event, ...fields }) => log(event, fields),
    });
    this.#link = link;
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

  #logLocked(error: unknown): void {
    const reason = error instanceof SecretStoreError ? error.reason : 'invalid';
    this.#options.log('relay.identity_unreadable', { reason });
  }
}

const encryptionUnavailable = () =>
  failure(
    'INTERNAL',
    'Windows의 암호화 기능을 쓸 수 없어 기기 키를 저장하지 않았습니다. PC를 다시 시작한 뒤 시도해 주세요.',
  );

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}
