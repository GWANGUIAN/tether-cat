import {
  decodePairingBook,
  encodePairingBook,
  Observable,
  openPhoneLink,
  type PairingBook,
  type PairingRecord,
  type RelayFeatures,
  type SavedPc,
} from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import { AppLock } from '../features/app-lock/index.js';
import { PhoneLogins } from '../features/connectors/index.js';
import { NotificationCenter } from '../features/notifications/index.js';
import { MAX_PCS, openPc, type Pc } from '../features/pcs/index.js';
import type { Platform } from '../platform/index.js';
import type { Arrival, ShareTarget } from './arrival.js';
import { findNotifiedPc } from './find-notified-pc.js';

export type SessionState =
  /** `notice`는 연결돼 있다가 끊긴 이유입니다. */
  | { status: 'unpaired'; notice?: 'revoked' | 'unreadable' }
  /** `pcs`는 연결한 순서대로 있고, `current`는 화면에 보이는 PC입니다. */
  | { status: 'paired'; pcs: readonly Pc[]; current: Pc };

/**
 * 연결한 PC의 목록과 지금 고른 PC, 앱 잠금, 앱 밖에서 들어온 것을 맡습니다. 고르지 않은 PC도 연결을
 * 유지합니다. 화면이 다시 그려져도 하나만 있습니다.
 */
export class Session {
  readonly state = new Observable<SessionState>({ status: 'unpaired' });
  readonly lock: AppLock;
  readonly notifications: NotificationCenter;
  readonly logins: PhoneLogins;
  readonly arrival = new Observable<Arrival | undefined>(undefined);
  /** 다른 PC가 남아 있을 때 PC가 이 폰을 해제했습니다. 그 PC의 이름을 한 번 알립니다. */
  readonly revokedName = new Observable<string | undefined>(undefined);
  readonly #platform: Platform;
  readonly #openLink: typeof openPhoneLink;
  #isOpen = false;
  #stopFinding = () => {};
  #cleaning: Promise<void> = Promise.resolve();
  /** 연결 정보를 차례로 저장합니다. 늦게 끝난 이전 저장이 새 목록을 덮지 않습니다. */
  #saving: Promise<void> = Promise.resolve();

  private constructor(platform: Platform, openLink: typeof openPhoneLink) {
    this.#platform = platform;
    this.#openLink = openLink;
    this.lock = new AppLock(platform.lock);
    this.notifications = new NotificationCenter(platform.notifications);
    this.logins = new PhoneLogins(platform);
    platform.notifications.onOpen((opened) => {
      this.arrival.set({ kind: 'notification', ...opened });
      this.#followNotification();
    });
    platform.onShare?.((shared) => this.arrival.set({ kind: 'share', shared }));
    platform.notifications.clearDelivered();
    platform.onResume(() => {
      platform.notifications.clearDelivered();
      this.#reconnect();
    });
    let isFirst = true;
    platform.onNetworkChange((online) => {
      // 처음 알림은 지금 상태일 뿐이라 막 시작한 연결을 끊지 않습니다.
      if (online && !isFirst) this.#reconnect();
      isFirst = false;
    });
  }

  /** 고른 PC의 저장된 방 목록까지 읽은 뒤에 끝납니다. 저장소를 열 수 없으면 던집니다. */
  static async open(platform: Platform, openLink = openPhoneLink): Promise<Session> {
    const session = new Session(platform, openLink);
    const book = await session.#readBook();
    if (book === 'unreadable') {
      await platform.vault.delete();
      await session.#resetPhone();
      session.state.set({ status: 'unpaired', notice: 'unreadable' });
    } else if (book) await session.#start(book);
    session.#isOpen = true;
    session.#followNotification();
    session.#cleaning = session.#deleteLeftovers();
    return session;
  }

  /** 새로 연결한 PC를 더하고 그 PC로 바꿉니다. 이미 있는 PC면 키만 바꾸고 대화는 그대로 둡니다. */
  async add(record: PairingRecord): Promise<Pc> {
    const id = record.pc.deviceId;
    const previous = this.#pcs.find((pc) => pc.id === id);
    if (!previous && this.#pcs.length >= MAX_PCS) {
      throw new AppErrorException(
        createAppError(
          'INVALID_INPUT',
          tr(`PC는 ${MAX_PCS}대까지 연결할 수 있어요.`, `You can connect up to ${MAX_PCS} PCs.`),
        ),
      );
    }
    const store = previous?.saved.store ?? `tethercat-${id}`;
    const saved: SavedPc = { ...record, store };
    // 지금 만드는 저장소를 남은 것으로 보고 지우지 않게 기다립니다.
    await this.#cleaning;
    // 연결을 지울 때 다 지우지 못한 대화가 섞이지 않게 합니다.
    if (!previous) await this.#platform.stores.delete(store);
    const replace = (pcs: readonly Pc[], added: SavedPc) =>
      previous
        ? pcs.map((pc) => (pc.id === id ? added : pc.saved))
        : [...pcs.map((pc) => pc.saved), added];
    // 이전 키로 이어진 연결을 끊기 전에 저장합니다. 저장하지 못하면 아무것도 바뀌지 않습니다.
    await this.#write({ pcs: replace(this.#pcs, saved), selected: id });
    if (previous) {
      // 이전 키로 등록한 푸시 주소가 남으면 알림이 두 번 옵니다.
      await this.notifications.remove(id);
      await previous.client.stop();
    }
    const pc = await this.#openPc(saved, true);
    await pc.client.start();
    this.#current?.client.setPrefetch(false);
    const pcs = previous
      ? this.#pcs.map((other) => (other.id === id ? pc : other))
      : [...this.#pcs, pc];
    this.state.set({ status: 'paired', pcs, current: pc });
    this.notifications.add(toNotified(pc));
    // 그사이 다른 PC의 이름이 바뀌어 새 PC 없이 저장했을 수 있습니다.
    await this.#save();
    return pc;
  }

  /** 사용자가 PC를 골랐습니다. 다른 PC에서 열려던 알림은 그만 찾습니다. */
  select(id: string): void {
    if (this.arrival.get()?.kind === 'notification') this.finishArrival();
    this.#show(id);
  }

  /** 공유받은 것을 넣을 곳을 골랐습니다. 그 PC로 바꾸면 화면이 이어서 엽니다. */
  putShared(target: ShareTarget): void {
    const arrival = this.arrival.get();
    if (arrival?.kind !== 'share') return;
    this.arrival.set({ ...arrival, target });
    this.#show(target.pcId);
  }

  /** 고른 곳이 이 PC면 공유받은 것을 한 번만 꺼냅니다. */
  takeShared(pcId: string): Extract<Arrival, { kind: 'share' }> | undefined {
    const arrival = this.arrival.get();
    if (arrival?.kind !== 'share' || arrival.target?.pcId !== pcId) return undefined;
    this.finishArrival();
    return arrival;
  }

  /** 새 버전을 물어볼 중계 서버입니다. 지금 PC의 것이 없으면 다른 PC의 것을 씁니다. */
  get updates(): RelayFeatures['updates'] | undefined {
    return [this.#current, ...this.#pcs]
      .map((pc) => pc?.client.updates)
      .find((updates) => updates !== undefined);
  }

  readonly finishArrival = (): void => {
    this.#stopFinding();
    this.arrival.set(undefined);
  };

  /** 이 폰에서 PC 한 대의 연결 정보와 대화를 지웁니다. PC에 닿지 않아도 됩니다. */
  async remove(id: string): Promise<void> {
    const pc = this.#pcs.find((item) => item.id === id);
    if (!pc) return;
    await this.#forget(pc);
    await this.notifications.remove(id);
    await pc.client.stop();
    await this.#platform.stores.delete(pc.saved.store);
    await this.#resetIfLast();
  }

  /** 앱 잠금을 풀 수 없을 때 모든 PC의 연결과 대화를 지웁니다. */
  async removeAll(): Promise<void> {
    for (const { id } of this.#pcs) await this.remove(id);
  }

  get #pcs(): readonly Pc[] {
    const state = this.state.get();
    return state.status === 'paired' ? state.pcs : [];
  }

  get #current(): Pc | undefined {
    const state = this.state.get();
    return state.status === 'paired' ? state.current : undefined;
  }

  async #start({ pcs: saved, selected }: PairingBook): Promise<void> {
    const currentId = saved.some(({ pc }) => pc.deviceId === selected)
      ? selected
      : saved[0]?.pc.deviceId;
    const pcs = await Promise.all(
      saved.map((item) => this.#openPc(item, item.pc.deviceId === currentId)),
    );
    const current = pcs.find(({ id }) => id === currentId);
    if (!current) return;
    // 저장된 방 목록까지 읽은 뒤에 화면을 그려, 빈 목록이 잠깐 보이지 않게 합니다.
    await current.client.start();
    this.state.set({ status: 'paired', pcs, current });
    for (const pc of pcs) if (pc !== current) void pc.client.start();
    this.notifications.start(pcs.map(toNotified));
  }

  async #openPc(saved: SavedPc, isCurrent: boolean): Promise<Pc> {
    const pc: Pc = openPc(saved, {
      store: await this.#platform.stores.open(saved.store),
      openLink: this.#openLink,
      isCurrent,
      onRevoked: () => void this.#handleRevoked(pc),
      // 저장하지 못해도 다음에 연결하면 다시 받습니다.
      onRename: () => void this.#save().catch(() => {}),
    });
    return pc;
  }

  #show(id: string): void {
    const state = this.state.get();
    if (state.status !== 'paired' || state.current.id === id) return;
    const next = state.pcs.find((pc) => pc.id === id);
    if (!next) return;
    state.current.client.setPrefetch(false);
    next.client.setPrefetch(true);
    // 오래 끊겨 있던 PC는 다음 시도까지 기다리는 중일 수 있습니다.
    if (next.client.getState().connection.status === 'connecting') next.client.reconnectNow();
    this.state.set({ ...state, current: next });
    // 저장하지 못하면 다음에 앱을 켤 때 이전 PC가 보일 뿐입니다.
    void this.#save().catch(() => {});
  }

  /** PC가 이 폰을 해제했습니다. 대화는 `SyncClient`가 이미 지웠습니다. */
  async #handleRevoked(pc: Pc): Promise<void> {
    // 이미 지웠거나 새 키로 바꾼 연결입니다.
    if (!this.#pcs.includes(pc)) return;
    const isLast = this.#pcs.length === 1;
    await this.#forget(pc, 'revoked');
    if (!isLast) this.revokedName.set(pc.name.get());
    await this.notifications.remove(pc.id, { isRevoked: true });
    await this.#platform.stores.delete(pc.saved.store);
    await this.#resetIfLast();
  }

  /** 화면과 저장된 연결 정보에서 뺍니다. 키를 먼저 지워야 중간에 앱이 꺼져도 다시 연결되지 않습니다. */
  async #forget(pc: Pc, notice?: 'revoked'): Promise<void> {
    const pcs = this.#pcs.filter((other) => other !== pc);
    const current = this.#current === pc ? pcs[0] : this.#current;
    const arrival = this.arrival.get();
    if (arrival?.kind === 'notification' && arrival.pcId === pc.id) this.finishArrival();
    localStorage.removeItem(pc.newChatKey);
    this.state.set(
      current
        ? { status: 'paired', pcs, current }
        : { status: 'unpaired', ...(notice && { notice }) },
    );
    current?.client.setPrefetch(true);
    await this.#save();
  }

  /** 지킬 대화가 없으므로 잠금도 풉니다. */
  async #resetIfLast(): Promise<void> {
    if (this.#pcs.length === 0) await this.#resetPhone();
  }

  async #resetPhone(): Promise<void> {
    this.lock.reset();
    await this.notifications.reset();
  }

  async #readBook(): Promise<PairingBook | 'unreadable' | undefined> {
    try {
      const saved = await this.#platform.vault.read();
      return saved === undefined ? undefined : (decodePairingBook(saved) ?? 'unreadable');
    } catch {
      // 폰을 복원하거나 Keystore가 초기화되면 키를 풀 수 없습니다. 다시 연결해야 합니다.
      return 'unreadable';
    }
  }

  #save(): Promise<void> {
    const pcs = this.#pcs.map(({ saved, name }) => ({
      ...saved,
      pc: { ...saved.pc, name: name.get() },
    }));
    return this.#write({ pcs, selected: this.#current?.id ?? '' });
  }

  /** 목록 전체를 한 번에 써서 일부만 저장되지 않게 합니다. */
  #write(book: PairingBook): Promise<void> {
    const { vault } = this.#platform;
    const write = () =>
      book.pcs.length === 0 ? vault.delete() : vault.write(encodePairingBook(book));
    const saving = this.#saving.then(write);
    this.#saving = saving.catch(() => {});
    return saving;
  }

  /** 연결을 지우다 앱이 꺼져 남은 대화를 지웁니다. */
  async #deleteLeftovers(): Promise<void> {
    const { stores } = this.#platform;
    try {
      const used = new Set(this.#pcs.map(({ saved }) => saved.store));
      const names = (await stores.list()).filter((name) => !used.has(name));
      await Promise.all(names.map((name) => stores.delete(name)));
    } catch {
      // 다음에 켤 때 다시 지웁니다.
    }
  }

  /** 누른 알림을 보낸 PC로 바꿉니다. 저장된 PC를 읽기 전에 왔으면 읽은 뒤에 합니다. */
  #followNotification(): void {
    const arrival = this.arrival.get();
    if (!this.#isOpen || arrival?.kind !== 'notification') return;
    this.#stopFinding();
    const pcId = arrival.pcId ?? (this.#pcs.length === 1 ? this.#current?.id : undefined);
    if (pcId !== undefined || this.#pcs.length === 0) {
      // 연결을 지운 PC의 알림은 무시합니다.
      if (!this.#pcs.some(({ id }) => id === pcId)) this.finishArrival();
      else this.#openNotification(arrival.ref, pcId);
      return;
    }
    this.#stopFinding = findNotifiedPc(this.#pcs, arrival.ref, (found) =>
      // 아무도 모르면 지금 화면에서 지워진 작업이라고 알립니다.
      this.#openNotification(arrival.ref, (found ?? this.#current)?.id),
    );
  }

  #openNotification(ref: string, pcId: string | undefined): void {
    if (pcId === undefined) return;
    this.arrival.set({ kind: 'notification', ref, pcId });
    this.#show(pcId);
  }

  #reconnect(): void {
    for (const { client } of this.#pcs) client.reconnectNow();
  }
}

const toNotified = ({ id, client, saved }: Pc) => ({ id, client, relayUrl: saved.relayUrl });
