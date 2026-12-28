import { createId as createLinkId, type LinkLog, type PhoneLinkState } from '@tethercat/link';
import {
  type AppError,
  AppErrorException,
  createAppError,
  type Ephemeral,
  type PermissionMode,
  type ReceivedRoomEvent,
  roomCreateResultSchema,
  roomHistoryResultSchema,
  type Snapshot,
} from '@tethercat/protocol';
import { z } from 'zod';
import type { LocalStore } from '../storage/local-store.js';
import { BlobCache } from './blob-cache.js';
import {
  type Cache,
  CACHE_VERSION,
  DamagedCacheError,
  isContinuous,
  readCache,
  readCachedEvents,
} from './cache-reader.js';
import { CacheWriter } from './cache-writer.js';
import { Observable } from './observable.js';
import type { ClientLink, LinkEvents } from './open-phone-link.js';
import { Outbox } from './outbox.js';
import { RoomSession } from './room-session.js';
import { shareUnchanged } from './share-unchanged.js';

/** 연결되면 미리 받아 두는 최근 방과 방마다의 이벤트 수입니다. */
export const PREFETCH_ROOMS = 20;
export const PREFETCH_EVENTS = 50;
const PAGE_EVENTS = 50;

export interface ClientState {
  /** 저장된 내용을 읽었습니다. 이 전에는 빈 목록을 "방이 없음"으로 보여 주지 않습니다. */
  loaded: boolean;
  connection: { status: PhoneLinkState['status']; error?: AppError };
  /** 중계 서버가 알려 준 PC의 접속 상태입니다. 중계 서버에 닿지 않았으면 `undefined`입니다. */
  pcOnline: boolean | undefined;
  /** 지금 상태가 PC와 같습니다. 아니면 저장된 승인 요청이나 "작업 중"을 믿지 않습니다. */
  synced: boolean;
  snapshot: Snapshot | undefined;
}

export interface SyncClientOptions {
  store: LocalStore;
  openLink: (events: LinkEvents) => ClientLink;
  /** PC에서 이 폰을 해제해 저장한 내용을 모두 지웠습니다. 기기 키도 지워야 합니다. */
  onRevoked: () => void;
  log: LinkLog;
  createId?: () => string;
  now?: () => number;
}

/** 저장된 내용을 먼저 보여 주고, PC와 연결되면 달라진 부분만 반영합니다. 화면을 모릅니다. */
export class SyncClient {
  readonly outbox: Outbox;
  readonly blobs: BlobCache;
  readonly #options: SyncClientOptions;
  readonly #createId: () => string;
  readonly #state = new Observable<ClientState>({
    loaded: false,
    connection: { status: 'stopped' },
    pcOnline: undefined,
    synced: false,
    snapshot: undefined,
  });
  readonly #sessions = new Set<RoomSession>();
  /** 방마다 이전 대화를 한 번에 하나씩만 받습니다. */
  readonly #filling = new Map<string, Promise<void>>();
  readonly #started = Promise.withResolvers<void>();
  #link: ClientLink | undefined;
  #writer: CacheWriter | undefined;
  /** 성공한 동기화 없이 연달아 저장에 실패한 횟수입니다. */
  #failures = 0;
  #stopped = false;

  constructor(options: SyncClientOptions) {
    this.#options = options;
    this.#createId = options.createId ?? createLinkId;
    this.outbox = new Outbox({
      store: options.store,
      createId: this.#createId,
      now: options.now ?? (() => Date.now()),
      send: async ({ id, roomId, text, delivery }) => {
        await this.#online().request(
          { id, type: 'message.send', roomId, text, delivery, attachments: [] },
          z.unknown(),
        );
      },
    });
    this.blobs = new BlobCache(options.store, () => this.#online());
  }

  readonly getState = (): ClientState => this.#state.get();
  readonly subscribe = (listener: () => void): (() => void) => this.#state.subscribe(listener);

  /** 저장된 내용을 내보낸 뒤 연결을 시작합니다. */
  async start(): Promise<void> {
    await this.#loadOutbox();
    const cache = await this.#loadCache();
    if (this.#stopped) return;
    this.#update({ loaded: true, snapshot: cache.snapshot });
    this.#connect(cache);
    this.#started.resolve();
  }

  /** 지금까지 받은 내용을 저장하고 연결을 끝냅니다. */
  async stop(): Promise<void> {
    this.#stopped = true;
    this.#link?.stop();
    await this.#writer?.settled();
  }

  /** 앱이 앞으로 왔거나 네트워크가 바뀌었을 때 부릅니다. */
  reconnectNow(): void {
    this.#link?.reconnectNow();
  }

  /** 다 쓰면 `close()`를 부릅니다. 열어 둔 방의 대화를 가장 먼저 받습니다. */
  openRoom(roomId: string): RoomSession {
    const session = new RoomSession(
      roomId,
      (target) => this.#loadOlder(target),
      (target) => this.#sessions.delete(target),
    );
    this.#sessions.add(session);
    void this.#loadSession(session);
    return session;
  }

  /** 연결돼 있어야 합니다. 새 방의 ID를 돌려줍니다. */
  async createRoom(options: {
    permissionMode: PermissionMode;
    connectorIds: string[];
    workspaceId?: string;
  }): Promise<string> {
    const { roomId } = await this.#online().request(
      { id: this.#createId(), type: 'room.create', ...options },
      roomCreateResultSchema,
    );
    return roomId;
  }

  async interrupt(roomId: string, runId?: string): Promise<void> {
    await this.#online().request(
      {
        id: this.#createId(),
        type: 'run.interrupt',
        roomId,
        ...(runId !== undefined && { runId }),
      },
      z.unknown(),
    );
  }

  async readDraft(roomId: string): Promise<string> {
    return z
      .string()
      .catch('')
      .parse(await this.#options.store.readDraft(roomId));
  }

  async saveDraft(roomId: string, text: string): Promise<void> {
    await this.#options.store.saveDraft(roomId, text);
  }

  async #loadOutbox(): Promise<void> {
    try {
      await this.outbox.load();
    } catch (error) {
      this.#log('outbox.unreadable', error);
    }
  }

  async #loadCache(): Promise<Cache> {
    const { store } = this.#options;
    try {
      return await readCache(store);
    } catch (error) {
      this.#log('cache.reset', error);
    }
    try {
      await store.resetCache(CACHE_VERSION);
    } catch (error) {
      // 저장하지 못해도 PC에서 받아 보여 줄 수는 있습니다.
      this.#log('cache.unwritable', error);
    }
    return { snapshot: undefined, ranges: [] };
  }

  #connect({ ranges }: Cache): void {
    const writer = new CacheWriter(this.#options.store, ranges, (error) => {
      if (this.#writer === writer) this.#recover(error);
    });
    const isCurrent = () => this.#writer === writer && !this.#stopped;
    /** 이미 바꾼 이전 연결에서 늦게 온 것은 무시합니다. */
    const whenCurrent =
      <A extends unknown[]>(run: (...args: A) => void) =>
      (...args: A) => {
        if (isCurrent()) run(...args);
      };
    this.#writer = writer;
    this.#link = this.#options.openLink({
      cursors: writer.cursors(),
      onStateChange: whenCurrent((state) => this.#handleLinkState(state)),
      onSnapshot: whenCurrent((snapshot) => this.#handleSnapshot(snapshot, writer)),
      onEvent: whenCurrent((event) => this.#handleEvent(event, writer)),
      onEphemeral: whenCurrent((items) => this.#handleEphemeral(items)),
      onRoomStart: whenCurrent((roomId, seq) => {
        writer.startRoom(roomId, seq);
        for (const session of this.#sessionsOf(roomId)) session.restart(seq + 1);
      }),
      onPcPresence: whenCurrent((pcOnline) => this.#update({ pcOnline })),
      log: this.#options.log,
    });
    this.#link.start();
  }

  #handleLinkState(state: PhoneLinkState): void {
    if (state.status === 'failed' && state.error.code === 'PAIRING_FAILED') {
      void this.#revoke();
      return;
    }
    this.#update({
      connection: state,
      ...(state.status !== 'online' && { synced: false, pcOnline: undefined }),
    });
    if (state.status !== 'online') {
      this.outbox.setOnline(false);
      for (const session of this.#sessions) session.clearPartial();
    }
  }

  #handleSnapshot(snapshot: Snapshot, writer: CacheWriter): void {
    const isFirst = !this.#state.get().synced;
    writer.saveSnapshot(snapshot);
    for (const session of this.#sessions) {
      // 방금 만든 방입니다. 받을 이전 대화가 없습니다.
      const isEmpty = snapshot.rooms.some(
        ({ id, lastSeq }) => id === session.roomId && lastSeq === 0,
      );
      if (isEmpty && session.firstSeq === undefined) session.restart(1);
    }
    this.#update({
      synced: true,
      pcOnline: true,
      snapshot: shareUnchanged(this.#state.get().snapshot, snapshot),
    });
    if (!isFirst) return;
    this.outbox.setOnline(true);
    void this.#prefetch(snapshot, writer);
  }

  #handleEvent(event: ReceivedRoomEvent, writer: CacheWriter): void {
    writer.append(event);
    for (const session of this.#sessionsOf(event.roomId)) session.append(event);
    if (event.type === 'message.user') this.outbox.confirm(event.clientMessageId);
  }

  #handleEphemeral(items: readonly Ephemeral[]): void {
    for (const item of items) {
      if (item.kind !== 'text.delta') continue;
      for (const session of this.#sessionsOf(item.roomId)) session.addDelta(item);
    }
  }

  /** 열어 둔 방, 최근 방의 순서로 이전 대화를 조용히 받아 둡니다. */
  async #prefetch({ rooms }: Snapshot, writer: CacheWriter): Promise<void> {
    const recent = rooms
      .filter(({ archived }) => !archived)
      .toSorted((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, PREFETCH_ROOMS)
      .map(({ id }) => id);
    const open = [...this.#sessions].map(({ roomId }) => roomId);
    for (const roomId of new Set([...open, ...recent])) {
      if (this.#writer !== writer || !this.#state.get().synced) return;
      await this.#fillRoom(roomId);
    }
    await writer.settled();
    if (this.#writer === writer) this.#failures = 0;
  }

  /** 보관한 이벤트가 적으면 이전 대화를 더 받습니다. 던지지 않습니다. */
  #fillRoom(roomId: string): Promise<void> {
    const running = this.#filling.get(roomId);
    if (running) return running;
    const filling = this.#fetchRecent(roomId)
      .catch((error: unknown) => this.#log('history.failed', error, roomId))
      .finally(() => this.#filling.delete(roomId));
    this.#filling.set(roomId, filling);
    return filling;
  }

  async #fetchRecent(roomId: string): Promise<void> {
    const range = this.#writer?.range(roomId);
    if (!range || !this.#state.get().synced) return;
    const missing = PREFETCH_EVENTS - (range.lastSeq - range.firstSeq + 1);
    if (missing > 0 && range.firstSeq > 1) {
      await this.#fetchHistory(roomId, range.firstSeq, missing);
    }
  }

  /** PC에서 `beforeSeq` 바로 앞의 대화를 받아 저장하고 화면에 붙입니다. */
  async #fetchHistory(roomId: string, beforeSeq: number, limit: number): Promise<void> {
    const writer = this.#writer;
    const { events } = await this.#online().request(
      { id: this.#createId(), type: 'room.history', roomId, beforeSeq, limit },
      roomHistoryResultSchema,
    );
    if (writer !== this.#writer) return;
    if (events.length === 0 || !isContinuous(events, beforeSeq)) {
      throw new AppErrorException(
        createAppError('INTERNAL', '이전 대화를 이어서 불러오지 못했습니다.'),
      );
    }
    writer?.prepend(roomId, events);
    for (const session of this.#sessionsOf(roomId)) {
      session.prepend(beforeSeq - events.length, events);
    }
  }

  async #loadSession(session: RoomSession): Promise<void> {
    const { roomId } = session;
    await this.#started.promise;
    await this.#readOlder(session);
    if (!this.#sessions.has(session)) return;
    if (session.firstSeq === undefined && this.#isEmptyRoom(roomId)) session.restart(1);
    await this.#fillRoom(roomId);
  }

  async #loadOlder(session: RoomSession): Promise<void> {
    if (await this.#readOlder(session)) return;
    // 미리 받는 중이면 같은 내용을 두 번 요청하지 않습니다.
    const { firstSeq } = session;
    await this.#filling.get(session.roomId);
    if (session.firstSeq !== firstSeq || firstSeq === undefined || firstSeq <= 1) return;
    await this.#fetchHistory(session.roomId, firstSeq, PAGE_EVENTS);
  }

  /** 폰에 저장된 이전 대화를 붙입니다. 저장된 것이 없으면 `false`입니다. */
  async #readOlder(session: RoomSession): Promise<boolean> {
    const { roomId } = session;
    const writer = this.#writer;
    // 아직 저장하지 않은 이벤트까지 읽어야 화면에 빈 곳이 생기지 않습니다.
    await writer?.settled();
    const range = writer?.range(roomId);
    // 캐시를 복구하는 중이면 끝난 뒤에 방을 다시 읽습니다.
    if (!writer || writer !== this.#writer || !range) return false;
    const beforeSeq = Math.min(session.firstSeq ?? Infinity, range.lastSeq + 1);
    try {
      const events = await readCachedEvents(this.#options.store, range, beforeSeq, PAGE_EVENTS);
      if (writer !== this.#writer) return false;
      session.prepend(beforeSeq - events.length, events);
      return events.length > 0;
    } catch (error) {
      if (writer !== this.#writer) return false;
      // 읽는 동안 오래된 이벤트가 정리됐거나 방이 새로 시작됐습니다.
      if (writer.range(roomId)?.firstSeq !== range.firstSeq) return this.#readOlder(session);
      this.#recover(error);
      return false;
    }
  }

  #isEmptyRoom(roomId: string): boolean {
    const summary = this.#state.get().snapshot?.rooms.find(({ id }) => id === roomId);
    return summary?.lastSeq === 0;
  }

  /**
   * 저장하지 못했거나 저장된 내용이 손상됐습니다. 처음에는 저장된 순번부터 다시 받고, 또 실패하거나
   * 손상됐으면 캐시만 비우고 다시 받습니다.
   */
  #recover(cause: unknown): void {
    this.#log('cache.failed', cause);
    const link = this.#link;
    const writer = this.#writer;
    this.#writer = undefined;
    this.#link = undefined;
    link?.stop();
    this.outbox.setOnline(false);
    this.#failures++;
    if (this.#failures > MAX_FAILURES) {
      this.#update({
        synced: false,
        connection: {
          status: 'failed',
          error: createAppError(
            'INTERNAL',
            '대화를 폰에 저장하지 못했습니다. 저장 공간을 확인하고 앱을 다시 켜 주세요.',
          ),
        },
      });
      return;
    }
    this.#update({ synced: false, connection: { status: 'connecting' } });
    void this.#reload(writer, cause instanceof DamagedCacheError || this.#failures > 1);
  }

  async #reload(writer: CacheWriter | undefined, reset: boolean): Promise<void> {
    await writer?.stop();
    if (reset) {
      await this.#options.store
        .resetCache(CACHE_VERSION)
        .catch((error: unknown) => this.#log('cache.unwritable', error));
    }
    const cache = await this.#loadCache();
    if (this.#stopped) return;
    this.#connect(cache);
    for (const session of this.#sessions) {
      session.restart(undefined);
      void this.#loadSession(session);
    }
  }

  async #revoke(): Promise<void> {
    const { store, onRevoked } = this.#options;
    const writer = this.#writer;
    this.#stopped = true;
    this.#link?.stop();
    this.outbox.setOnline(false);
    await writer?.stop();
    try {
      await store.deleteAll();
    } catch (error) {
      this.#log('store.delete_failed', error);
    }
    this.#sessions.clear();
    this.#update({ synced: false, snapshot: undefined, connection: { status: 'stopped' } });
    onRevoked();
  }

  #sessionsOf(roomId: string): RoomSession[] {
    return [...this.#sessions].filter((session) => session.roomId === roomId);
  }

  #online(): ClientLink {
    if (this.#link && this.#state.get().synced) return this.#link;
    throw new AppErrorException(createAppError('PC_OFFLINE', 'PC와 연결되지 않았습니다.'));
  }

  #update(changes: Partial<ClientState>): void {
    this.#state.set({ ...this.#state.get(), ...changes });
  }

  #log(event: string, error: unknown, roomId?: string): void {
    const reason =
      error instanceof AppErrorException
        ? error.appError.code
        : error instanceof Error
          ? error.name
          : typeof error;
    this.#options.log({ event, reason, ...(roomId !== undefined && { roomId }) });
  }
}

const MAX_FAILURES = 3;
