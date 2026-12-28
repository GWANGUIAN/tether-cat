import {
  decodePairingRecord,
  encodePairingRecord,
  type LocalStore,
  Observable,
  openPhoneLink,
  type PairingRecord,
  SyncClient,
} from '@tethercat/client';
import type { LinkLogEntry } from '@tethercat/link';
import type { Platform } from '../platform/index.js';

export type SessionState =
  /** `notice`는 연결돼 있다가 끊긴 이유입니다. */
  | { status: 'unpaired'; notice?: 'revoked' | 'unreadable' }
  | { status: 'paired'; client: SyncClient; pcName: string };

/** 저장된 연결 정보로 PC와의 연결을 켜고 끕니다. 화면이 다시 그려져도 하나만 있습니다. */
export class Session {
  readonly state = new Observable<SessionState>({ status: 'unpaired' });
  readonly #platform: Platform;
  readonly #store: LocalStore;

  private constructor(platform: Platform, store: LocalStore) {
    this.#platform = platform;
    this.#store = store;
    platform.onResume(() => this.#reconnect());
    let isFirst = true;
    platform.onNetworkChange((online) => {
      // 처음 알림은 지금 상태일 뿐이라 막 시작한 연결을 끊지 않습니다.
      if (online && !isFirst) this.#reconnect();
      isFirst = false;
    });
  }

  /** 저장된 방 목록까지 읽은 뒤에 끝납니다. 저장소를 열 수 없으면 던집니다. */
  static async open(platform: Platform): Promise<Session> {
    const session = new Session(platform, await platform.openStore());
    const saved = await session.#readRecord();
    if (saved === 'unreadable') {
      await session.#forget();
      session.state.set({ status: 'unpaired', notice: 'unreadable' });
    } else if (saved) await session.#start(saved);
    return session;
  }

  /** 새로 연결한 PC로 시작합니다. 이전에 연결한 PC의 대화가 남아 있으면 지웁니다. */
  async pair(record: PairingRecord): Promise<void> {
    await this.#store.deleteAll();
    await this.#platform.vault.write(encodePairingRecord(record));
    await this.#start(record);
  }

  /** 이 폰에서 연결 정보와 대화를 지웁니다. PC에 닿지 않아도 됩니다. */
  async unpair(): Promise<void> {
    const state = this.state.get();
    if (state.status === 'paired') await state.client.stop();
    await this.#forget();
    this.state.set({ status: 'unpaired' });
  }

  async #start(record: PairingRecord): Promise<void> {
    const client = new SyncClient({
      store: this.#store,
      openLink: (events) => openPhoneLink(record, events),
      onRevoked: () => void this.#handleRevoked(),
      log: logForDevelopment,
    });
    // 저장된 방 목록까지 읽은 뒤에 화면을 바꿔, 빈 목록이 잠깐 보이지 않게 합니다.
    await client.start();
    this.state.set({ status: 'paired', client, pcName: record.pc.name });
  }

  async #readRecord(): Promise<PairingRecord | 'unreadable' | undefined> {
    try {
      const saved = await this.#platform.vault.read();
      return saved === undefined ? undefined : (decodePairingRecord(saved) ?? 'unreadable');
    } catch {
      // 폰을 복원하거나 Keystore가 초기화되면 키를 풀 수 없습니다. 다시 연결해야 합니다.
      return 'unreadable';
    }
  }

  async #handleRevoked(): Promise<void> {
    await this.#platform.vault.delete();
    this.state.set({ status: 'unpaired', notice: 'revoked' });
  }

  async #forget(): Promise<void> {
    await this.#store.deleteAll();
    await this.#platform.vault.delete();
  }

  #reconnect(): void {
    const state = this.state.get();
    if (state.status === 'paired') state.client.reconnectNow();
  }
}

/** 대화 내용은 `link`가 기록에 넣지 않습니다. 배포한 앱은 아무것도 기록하지 않습니다. */
function logForDevelopment({ event, ...fields }: LinkLogEntry): void {
  if (import.meta.env.MODE !== 'production') console.info(event, fields);
}
