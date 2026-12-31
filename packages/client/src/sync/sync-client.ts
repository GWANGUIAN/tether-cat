import {
  createId as createLinkId,
  type ExecutableRequest,
  type LinkLog,
  uploadBlob,
  type PhoneLinkState,
} from '@tethercat/link';
import { tr } from '@tethercat/i18n';
import {
  type AppError,
  AppErrorException,
  type ApprovalDevice,
  type ConnectorLink,
  connectorLinkSchema,
  type ConnectorLoginAnswer,
  type ConnectorTestResult,
  connectorTestResultSchema,
  createAppError,
  type Ephemeral,
  type FileRef,
  forkResultSchema,
  MAX_QUERY_LENGTH,
  type MyInfo,
  type MyInfoItem,
  myInfoSchema,
  type MyInfoValues,
  type NotificationSettings,
  notificationTargetSchema,
  type PermissionMode,
  type QuestionAnswers,
  type ReceivedRoomEvent,
  reduceRoom,
  roomHistoryResultSchema,
  scheduleHistorySchema,
  type ScheduleInput,
  type ScheduleRun,
  type SearchHit,
  searchResultSchema,
  type Snapshot,
  type Template,
  type UndoResult,
  undoResultSchema,
  type UsageLimit,
  usageSchema,
} from '@tethercat/protocol';
import type { PushSupport, PushTarget } from '@tethercat/protocol/relay';
import { z } from 'zod';
import { roomToMarkdown } from '../export/room-markdown.js';
import type { LocalStore, ReadingPosition } from '../storage/local-store.js';
import { BlobCache } from './blob-cache.js';
import { BrowserWatcher } from './browser-watcher.js';
import {
  type Cache,
  CACHE_VERSION,
  DamagedCacheError,
  isContinuous,
  readCache,
  readCachedEvents,
} from './cache-reader.js';
import { CacheWriter, MAX_ROOM_EVENTS } from './cache-writer.js';
import { Observable } from './observable.js';
import type { ClientLink, LinkEvents, RelayFeatures } from './open-phone-link.js';
import { Outbox, type OutboxOptions } from './outbox.js';
import { ReadTracker } from './read-tracker.js';
import { RoomSession } from './room-session.js';
import { shareUnchanged } from './share-unchanged.js';
import { addDelta, settleAnswers, type StreamingAnswer } from './streaming-answers.js';

/** 연결되면 미리 받아 두는 최근 방과 방마다의 이벤트 수입니다. */
export const PREFETCH_ROOMS = 20;
export const PREFETCH_EVENTS = 50;
const PAGE_EVENTS = 50;
/** 검색 결과로 한 번에 보여 줄 메시지의 수입니다. */
const SEARCH_LIMIT = 50;
/** 대화를 내보낼 때 한 번에 받는 이벤트의 수입니다. */
const EXPORT_EVENTS = 200;
/** 예약 하나에서 보여 줄 실행 기록의 수입니다. */
const HISTORY_LIMIT = 50;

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
  /** `false`면 최근 방의 이전 대화를 미리 받지 않습니다. 화면에 보이지 않는 PC에 씁니다. */
  prefetch?: boolean;
  createId?: () => string;
  now?: () => number;
}

export type ApprovalAnswer =
  /** `allowEdits`면 이번 작업의 나머지 편집도, `allowSite`면 이 사이트의 다음 입력도 허용합니다. */
  | { decision: 'allow'; allowEdits?: boolean; allowSite?: boolean }
  | { decision: 'deny'; note?: string };

/** 저장된 내용을 먼저 보여 주고, PC와 연결되면 달라진 부분만 반영합니다. 화면을 모릅니다. */
export class SyncClient {
  readonly outbox: Outbox;
  readonly blobs: BlobCache;
  readonly reads: ReadTracker;
  readonly #watcher: BrowserWatcher;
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
  /** 방마다 쓰고 있는 답변입니다. 열지 않은 방도 모아야 열었을 때 처음부터 보입니다. */
  readonly #answers = new Map<string, readonly StreamingAnswer[]>();
  /** 이 순번까지 받기를 기다리는 방입니다. */
  readonly #arrivals = new Set<{ roomId: string; seq: number; resolve: () => void }>();
  readonly #started = Promise.withResolvers<void>();
  #link: ClientLink | undefined;
  #writer: CacheWriter | undefined;
  /** 성공한 동기화 없이 연달아 저장에 실패한 횟수입니다. */
  #failures = 0;
  /** 지금 화면에 보이는 방입니다. PC가 이 방의 일을 알림으로 보내지 않게 합니다. */
  #viewing: string | undefined;
  #prefetches: boolean;
  #stopped = false;

  constructor(options: SyncClientOptions) {
    this.#options = options;
    this.#prefetches = options.prefetch ?? true;
    this.#createId = options.createId ?? createLinkId;
    this.outbox = new Outbox({
      store: options.store,
      createId: this.#createId,
      now: options.now ?? (() => Date.now()),
      upload: (attachments, progress) => this.#upload(attachments, progress),
      send: async ({ id, roomId, text, delivery, newRoom, attachments = [] }) => {
        if (newRoom && !this.#hasRoom(roomId)) {
          this.reads.begin(roomId);
          await this.#request({ type: 'room.create', roomId, ...newRoom });
        }
        await this.#online().request(
          { id, type: 'message.send', roomId, text, delivery, attachments },
          z.unknown(),
        );
      },
    });
    this.blobs = new BlobCache(options.store, () => this.#online());
    this.#watcher = new BrowserWatcher({
      setWatching: (roomId, enabled) => this.#request({ type: 'browser.watch', roomId, enabled }),
      download: (blobId, isCancelled) => this.blobs.peek(blobId, { isCancelled }),
    });
    this.reads = new ReadTracker(options.store, (error) => this.#log('view.unwritable', error));
  }

  async #upload(
    attachments: readonly FileRef[],
    { onProgress, isCancelled }: Parameters<OutboxOptions['upload']>[1],
  ): Promise<boolean> {
    const total = attachments.reduce((sum, { size }) => sum + size, 0);
    let done = 0;
    for (const { blobId, size } of attachments) {
      const bytes = await this.#options.store.readUpload(blobId);
      // 없으면 PC가 이미 보관한 파일입니다. 예전에 보낸 메시지를 다시 보낼 때 그렇습니다.
      if (bytes) {
        const isDone = await uploadBlob(this.#online(), {
          blobId,
          bytes,
          isCancelled,
          onProgress: (sent) => onProgress((done + sent) / total),
        });
        if (!isDone) return false;
        await this.blobs.put(blobId, bytes);
      }
      done += size;
    }
    return true;
  }

  readonly getState = (): ClientState => this.#state.get();
  readonly subscribe = (listener: () => void): (() => void) => this.#state.subscribe(listener);

  /** 저장된 내용을 내보낸 뒤 연결을 시작합니다. */
  async start(): Promise<void> {
    await this.#loadOutbox();
    const cache = await this.#loadCache();
    await this.#loadReads(cache);
    if (this.#stopped) return;
    this.#update({ loaded: true, snapshot: cache.snapshot });
    this.#connect(cache);
    this.#started.resolve();
  }

  /** 지금까지 받은 내용을 저장하고 연결을 끝냅니다. */
  async stop(): Promise<void> {
    this.#stopped = true;
    this.#link?.stop();
    await Promise.all([this.#writer?.settled(), this.reads.settled()]);
  }

  /** 화면에 보이는 PC가 바뀔 때 부릅니다. 켜면 최근 방의 이전 대화를 바로 받기 시작합니다. */
  setPrefetch(enabled: boolean): void {
    if (this.#prefetches === enabled) return;
    this.#prefetches = enabled;
    const { snapshot, synced } = this.#state.get();
    if (enabled && synced && snapshot && this.#writer) void this.#prefetch(snapshot, this.#writer);
  }

  /** 앱이 앞으로 왔거나 네트워크가 바뀌었을 때 부릅니다. */
  reconnectNow(): void {
    this.#link?.reconnectNow();
  }

  /** 다 쓰면 `close()`를 부릅니다. 열어 둔 방의 대화를 가장 먼저 받습니다. */
  openRoom(roomId: string): RoomSession {
    const session = this.#createSession(roomId);
    void this.#loadSession(session);
    return session;
  }

  /**
   * 아직 없는 방을 엽니다. 연결되지 않아도 바로 쓸 수 있고, `newRoom`을 넣어 메시지를 보내면 PC가
   * 이 ID로 방을 만듭니다.
   */
  openNewRoom(): RoomSession {
    const session = this.#createSession(this.#createId());
    session.restart(1);
    session.finishLoading();
    return session;
  }

  /** 연결돼 있어야 합니다. 바뀐 결과는 방 목록으로 옵니다. */
  async updateRoom(
    roomId: string,
    changes: {
      title?: string;
      pinned?: boolean;
      archived?: boolean;
      permissionMode?: PermissionMode;
      connectorIds?: string[];
    },
  ): Promise<void> {
    await this.#request({ type: 'room.update', roomId, ...changes });
  }

  /**
   * 방과 대화를 PC와 폰에서 지웁니다. 되돌릴 수 없으므로 사용자에게 확인한 뒤에 부릅니다. 연결돼 있어야
   * 하며, 저장된 대화는 방이 빠진 목록을 받을 때 지웁니다.
   */
  async deleteRoom(roomId: string): Promise<void> {
    await this.#request({ type: 'room.delete', roomId });
    const unsent = this.outbox.getMessages().filter((message) => message.roomId === roomId);
    await Promise.all([
      ...unsent.map(({ id }) => this.outbox.discard(id)),
      this.saveDraft(roomId, ''),
    ]);
  }

  /**
   * 어느 답변까지의 대화로 새 방을 만들고 그 ID를 돌려줍니다. 옮긴 대화를 모두 받은 뒤에 끝나므로 바로
   * 열 수 있습니다.
   */
  async forkRoom(roomId: string, messageId: string): Promise<string> {
    const newRoomId = this.#createId();
    const request = {
      id: this.#createId(),
      type: 'room.fork',
      roomId,
      messageId,
      newRoomId,
    } as const;
    const { lastSeq } = await this.#online().request(request, forkResultSchema);
    // 이미 본 대화입니다.
    this.reads.markRead(newRoomId, lastSeq);
    await new Promise<void>((resolve) => {
      this.#arrivals.add({ roomId: newRoomId, seq: lastSeq, resolve });
      this.#settleArrivals();
    });
    return newRoomId;
  }

  /**
   * 대화 전체를 Markdown으로 만듭니다. 폰에는 최근 대화만 있으므로 PC에서 처음부터 다시 받고, 저장하지는
   * 않습니다.
   */
  async exportRoom(roomId: string, timeZone: string): Promise<{ title: string; text: string }> {
    const summary = this.#state.get().snapshot?.rooms.find(({ id }) => id === roomId);
    if (!summary)
      throw new AppErrorException(
        createAppError('NOT_FOUND', tr('채팅방이 없습니다.', 'There are no chats.')),
      );
    const pages: ReceivedRoomEvent[][] = [];
    for (let beforeSeq = summary.lastSeq + 1; beforeSeq > 1;) {
      const events = await this.#readHistory(roomId, beforeSeq, EXPORT_EVENTS);
      pages.push(events);
      beforeSeq -= events.length;
    }
    const room = reduceRoom(pages.toReversed().flat());
    return { title: summary.title, text: roomToMarkdown(summary.title, room, timeZone) };
  }

  /** PC에 있는 모든 대화에서 찾습니다. 최근 것부터 돌려줍니다. */
  async searchMessages(query: string): Promise<SearchHit[]> {
    const { hits } = await this.#online().request(
      {
        id: this.#createId(),
        type: 'room.search',
        query: query.slice(0, MAX_QUERY_LENGTH),
        limit: SEARCH_LIMIT,
      },
      searchResultSchema,
    );
    return hits;
  }

  /** Claude 구독의 사용 한도입니다. 알 수 없으면 비어 있습니다. */
  async readUsage(): Promise<UsageLimit[]> {
    const request = { id: this.#createId(), type: 'usage.read' } as const;
    return (await this.#online().request(request, usageSchema)).limits;
  }

  /** 로그인을 시작합니다. 결과는 `snapshot`의 연동 상태로 알 수 있습니다. */
  async connectConnector(
    connectorId: string,
    method?: string,
    openOn?: ApprovalDevice,
  ): Promise<void> {
    await this.#request({
      type: 'connector.connect',
      connectorId,
      ...(method !== undefined && { method }),
      ...(openOn !== undefined && { openOn }),
    });
  }

  /** 이 기기에서 열 승인 화면의 주소와 코드입니다. 저장하거나 기록하지 않습니다. */
  async readConnectorLink(connectorId: string): Promise<ConnectorLink> {
    const request = { id: this.#createId(), type: 'connector.link', connectorId } as const;
    return this.#online().request(request, connectorLinkSchema);
  }

  /** 브라우저에서 로그인하고 돌아온 답을 PC에 넘깁니다. 저장하지 않으므로 연결돼 있어야 합니다. */
  async finishConnectorLogin(connectorId: string, answer: ConnectorLoginAnswer): Promise<void> {
    await this.#request({ type: 'connector.finish', connectorId, answer });
  }

  /** 승인했는지 바로 확인합니다. 찾지 못하면 `CONNECTOR_NOT_FOUND_IN_ACCOUNT`를 던집니다. */
  async checkConnector(connectorId: string): Promise<void> {
    await this.#request({ type: 'connector.check', connectorId });
  }

  async disconnectConnector(connectorId: string): Promise<void> {
    await this.#request({ type: 'connector.disconnect', connectorId });
  }

  async testConnector(connectorId: string): Promise<ConnectorTestResult> {
    return this.#online().request(
      { id: this.#createId(), type: 'connector.test', connectorId },
      connectorTestResultSchema,
    );
  }

  /** 실행이 끝났는데도 전달되지 않은 지시를 뺍니다. */
  async cancelMessage(roomId: string, messageId: string): Promise<void> {
    await this.#request({ type: 'message.cancel', roomId, messageId });
  }

  /** 이미 끝난 질문이면 `REQUEST_EXPIRED`를 던집니다. */
  async answerQuestion(requestId: string, answers: QuestionAnswers): Promise<void> {
    await this.#request({ type: 'question.respond', requestId, answers });
  }

  /** 이미 끝난 승인 요청이면 `REQUEST_EXPIRED`를 던집니다. */
  async respondToApproval(requestId: string, answer: ApprovalAnswer): Promise<void> {
    await this.#request({ type: 'approval.respond', requestId, ...answer });
  }

  /**
   * 로그인 값을 PC에 보냅니다. 보내지 못해도 저장하거나 다시 보내지 않습니다. 이미 끝난 요청이면
   * `REQUEST_EXPIRED`를 던집니다.
   */
  async submitSecrets(requestId: string, values: Record<string, string>): Promise<void> {
    await this.#request({
      type: 'secret.respond',
      requestId,
      response: { kind: 'values', values },
    });
  }

  async cancelSecrets(requestId: string): Promise<void> {
    await this.#request({ type: 'secret.respond', requestId, response: { kind: 'cancelled' } });
  }

  /**
   * 작업이 쓰는 브라우저 화면(JPEG)을 받습니다. 연결이 끊겼다 이어지면 다시 받고, 돌려받은 함수를
   * 부르면 PC도 더 보내지 않습니다.
   */
  watchBrowser(roomId: string, onFrame: (image: Uint8Array) => void): () => void {
    return this.#watcher.watch(roomId, onFrame);
  }

  /** 작업이 바꾼 파일을 되돌립니다. `conflict`면 사용자에게 확인하고 `overwrite`로 다시 부릅니다. */
  undoFiles(
    roomId: string,
    target: { runId: string; paths: string[]; overwrite: boolean },
  ): Promise<UndoResult> {
    return this.#online().request(
      { id: this.#createId(), type: 'files.undo', roomId, ...target },
      undoResultSchema,
    );
  }

  /** 등록한 내 정보를 PC에서 읽습니다. 폰에 저장하지 않으므로 화면을 닫으면 값을 버려야 합니다. */
  readMyInfo(): Promise<MyInfo> {
    return this.#online().request({ id: this.#createId(), type: 'my_info.read' }, myInfoSchema);
  }

  async saveMyInfo(values: MyInfoValues): Promise<void> {
    await this.#request({ type: 'my_info.save', values });
  }

  async deleteMyInfo(items: MyInfoItem[]): Promise<void> {
    await this.#request({ type: 'my_info.delete', items });
  }

  async setMyInfoEnabled(enabled: boolean): Promise<void> {
    await this.#request({ type: 'my_info.set_enabled', enabled });
  }

  async forgetMyInfoSite(site: string): Promise<void> {
    await this.#request({ type: 'my_info.forget_site', site });
  }

  /**
   * PC의 이름을 바꿉니다. 비우면 컴퓨터 이름으로 돌아가고, 바뀐 이름은 `snapshot`으로 옵니다. 이전 버전의
   * PC면 보내지 않고 `VERSION_MISMATCH`를 던집니다.
   */
  async renamePc(name: string): Promise<void> {
    if (this.#state.get().snapshot?.pc.computerName === undefined) {
      throw new AppErrorException(
        createAppError(
          'VERSION_MISMATCH',
          tr('PC 앱을 업데이트하면 바꿀 수 있어요.', 'Update the PC app to change this.'),
        ),
      );
    }
    await this.#request({ type: 'pc.rename', name });
  }

  /** 같은 ID가 있으면 고칩니다. 바뀐 결과는 `snapshot`으로 옵니다. */
  async saveTemplate(template: Template): Promise<void> {
    await this.#request({ type: 'template.save', template });
  }

  async deleteTemplate(templateId: string): Promise<void> {
    await this.#request({ type: 'template.delete', templateId });
  }

  /** 같은 ID가 있으면 고칩니다. 저장할 수 없는 시각이거나 너무 잦으면 `INVALID_INPUT`을 던집니다. */
  async saveSchedule(schedule: ScheduleInput): Promise<void> {
    await this.#request({ type: 'schedule.save', schedule });
  }

  async deleteSchedule(scheduleId: string): Promise<void> {
    await this.#request({ type: 'schedule.delete', scheduleId });
  }

  async setScheduleEnabled(scheduleId: string, enabled: boolean): Promise<void> {
    await this.#request({ type: 'schedule.set_enabled', scheduleId, enabled });
  }

  /** 지금 한 번 실행합니다. 이전 실행이 끝나지 않았으면 `INVALID_INPUT`을 던집니다. */
  async runSchedule(scheduleId: string): Promise<void> {
    await this.#request({ type: 'schedule.run', scheduleId });
  }

  /** 최근 실행부터 돌려줍니다. */
  async readScheduleHistory(scheduleId: string): Promise<ScheduleRun[]> {
    const { runs } = await this.#online().request(
      { id: this.#createId(), type: 'schedule.history', scheduleId, limit: HISTORY_LIMIT },
      scheduleHistorySchema,
    );
    return runs;
  }

  async interrupt(roomId: string, runId?: string): Promise<void> {
    await this.#request({
      type: 'run.interrupt',
      roomId,
      ...(runId !== undefined && { runId }),
    });
  }

  /** 화면에 보이는 방이 바뀔 때 부릅니다. 앱을 내렸거나 방이 아니면 `undefined`입니다. */
  viewRoom(roomId: string | undefined): void {
    if (this.#viewing === roomId) return;
    this.#viewing = roomId;
    if (this.#state.get().synced) this.#sendView();
  }

  /** 이 폰의 알림 설정입니다. 없으면 PC가 알림을 보내지 않습니다. */
  async setNotificationSettings(settings: NotificationSettings | undefined): Promise<void> {
    await this.#request({ type: 'notification.update', ...(settings && { settings }) });
  }

  /** 누른 알림이 어느 방의 일인지 찾습니다. PC에 없으면 `NOT_FOUND`를 던집니다. */
  async findNotificationRoom(ref: string): Promise<string> {
    const { snapshot } = this.#state.get();
    const pending = snapshot?.pendingRequests.find(({ requestId }) => requestId === ref);
    if (pending) return pending.roomId;
    const { roomId } = await this.#online().request(
      { id: this.#createId(), type: 'notification.open', ref },
      notificationTargetSchema,
    );
    return roomId;
  }

  /** 연결을 시작하기 전에는 `undefined`입니다. PC와 버전이 달라 연결되지 않아도 쓸 수 있습니다. */
  get updates(): RelayFeatures['updates'] | undefined {
    return this.#link?.relay?.updates;
  }

  readPushSupport(): Promise<PushSupport> {
    return this.#relay().readPushSupport();
  }

  setPushTarget(target: PushTarget | undefined): Promise<void> {
    return this.#relay().setPushTarget(target);
  }

  /** PC가 꺼져 있어도 중계 서버에는 닿을 수 있습니다. */
  #relay(): RelayFeatures {
    if (!this.#link)
      throw new AppErrorException(
        createAppError('PC_OFFLINE', tr('PC와 연결되지 않았습니다.', 'Not connected to your PC.')),
      );
    const { relay } = this.#link;
    if (!relay) throw new Error('중계 서버를 거치지 않는 연결입니다.');
    return relay;
  }

  #sendView(): void {
    const roomId = this.#viewing;
    // 전하지 못했으면 연결이 끊긴 것이고, 다시 이어지면 새로 보냅니다.
    this.#request({ type: 'room.view', ...(roomId !== undefined && { roomId }) }).catch(() => {});
  }

  /** 방을 나갈 때 보던 위치입니다. 맨 아래였으면 `undefined`입니다. */
  savePosition(roomId: string, position: ReadingPosition | undefined): void {
    this.reads.savePosition(roomId, position);
  }

  #createSession(roomId: string): RoomSession {
    const session = new RoomSession(
      roomId,
      (target, count) => this.#loadOlder(target, count),
      (target) => this.#sessions.delete(target),
    );
    session.setStreaming(this.#answers.get(roomId) ?? []);
    this.#sessions.add(session);
    return session;
  }

  async #request(request: NewRequest): Promise<void> {
    await this.#online().request({ id: this.#createId(), ...request }, z.unknown());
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

  async #loadReads({ ranges }: Cache): Promise<void> {
    try {
      await this.reads.load(ranges, (range, count) =>
        readCachedEvents(this.#options.store, range, range.lastSeq + 1, count),
      );
    } catch (error) {
      // 안 읽은 수만 틀릴 수 있습니다. 손상된 대화는 방을 열 때 다시 받습니다.
      this.#log('view.unreadable', error);
    }
  }

  async #loadCache(): Promise<Cache> {
    const { store } = this.#options;
    try {
      const cache = await readCache(store);
      if (cache) return cache;
      // 처음 연결했습니다. 비울 것은 없고 형식 버전만 적습니다.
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
        this.reads.start(roomId, seq);
        this.#answers.delete(roomId);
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
    // 쓰고 있던 답변은 그대로 둡니다. 다시 연결하면 PC가 처음부터 다시 보냅니다.
    if (state.status !== 'online') this.outbox.setOnline(false);
  }

  #handleSnapshot(snapshot: Snapshot, writer: CacheWriter): void {
    const isFirst = !this.#state.get().synced;
    writer.saveSnapshot(snapshot);
    this.reads.keepOnly(new Set(snapshot.rooms.map(({ id }) => id)));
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
    this.#settleArrivals();
    if (!isFirst) return;
    this.outbox.setOnline(true);
    this.#watcher.resume();
    this.#sendView();
    void this.#prefetch(snapshot, writer);
  }

  #handleEvent(event: ReceivedRoomEvent, writer: CacheWriter): void {
    const { roomId } = event;
    const answers = settleAnswers(this.#answers.get(roomId) ?? [], event);
    this.#answers.set(roomId, answers);
    writer.append(event);
    this.reads.count(roomId, [event]);
    for (const session of this.#sessionsOf(roomId)) session.append(event, answers);
    if (event.type === 'message.user') this.outbox.confirm(event.clientMessageId);
    this.#settleArrivals();
  }

  #settleArrivals(): void {
    for (const arrival of this.#arrivals) {
      const { roomId, seq, resolve } = arrival;
      if (!this.#hasRoom(roomId) || (this.#writer?.range(roomId)?.lastSeq ?? 0) < seq) continue;
      this.#arrivals.delete(arrival);
      resolve();
    }
  }

  #handleEphemeral(items: readonly Ephemeral[]): void {
    for (const item of items) {
      if (item.kind === 'browser.frame') this.#watcher.receive(item.roomId, item.blobId);
      if (item.kind !== 'text.delta') continue;
      const answers = addDelta(this.#answers.get(item.roomId) ?? [], item);
      this.#answers.set(item.roomId, answers);
      for (const session of this.#sessionsOf(item.roomId)) session.setStreaming(answers);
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
      if (!this.#prefetches && !open.includes(roomId)) break;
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
    const events = await this.#readHistory(roomId, beforeSeq, limit);
    if (writer !== this.#writer) return;
    writer?.prepend(roomId, events);
    this.reads.count(roomId, events);
    for (const event of events) {
      // 답을 받지 못하고 끊긴 메시지가 이미 대화에 들어 있을 수 있습니다.
      if (event.type === 'message.user') this.outbox.confirm(event.clientMessageId);
    }
    for (const session of this.#sessionsOf(roomId)) {
      session.prepend(beforeSeq - events.length, events);
    }
  }

  /** PC에서 `beforeSeq` 바로 앞의 대화를 받습니다. 빠진 것이 있으면 던집니다. */
  async #readHistory(
    roomId: string,
    beforeSeq: number,
    limit: number,
  ): Promise<ReceivedRoomEvent[]> {
    const { events } = await this.#online().request(
      { id: this.#createId(), type: 'room.history', roomId, beforeSeq, limit },
      roomHistoryResultSchema,
    );
    if (events.length === 0 || !isContinuous(events, beforeSeq)) {
      throw new AppErrorException(
        createAppError(
          'INTERNAL',
          tr('이전 대화를 이어서 불러오지 못했습니다.', 'Couldn’t load earlier messages.'),
        ),
      );
    }
    return events;
  }

  async #loadSession(session: RoomSession): Promise<void> {
    const { roomId } = session;
    await this.#started.promise;
    const [readSeq, position] = [this.reads.readSeq(roomId), this.reads.position(roomId)];
    session.open({ readSeq, ...(position && { position }) });
    // 읽던 위치와 첫 안 읽은 메시지까지 한 번에 읽어야 열자마자 그 자리를 보여 줄 수 있습니다.
    const from = Math.min(position?.seq ?? Infinity, readSeq + 1);
    const lastSeq = this.#writer?.range(roomId)?.lastSeq ?? 0;
    const count = Math.min(
      Math.max(PAGE_EVENTS, lastSeq - from + 1 + LEAD_EVENTS),
      MAX_ROOM_EVENTS,
    );
    await this.#readOlder(session, count);
    if (
      this.#sessions.has(session) &&
      session.firstSeq === undefined &&
      this.#isEmptyRoom(roomId)
    ) {
      session.restart(1);
    }
    session.finishLoading();
    if (!this.#sessions.has(session)) return;
    await this.#fillRoom(roomId);
  }

  async #loadOlder(session: RoomSession, count = PAGE_EVENTS): Promise<void> {
    if (await this.#readOlder(session, count)) return;
    // 미리 받는 중이면 같은 내용을 두 번 요청하지 않습니다.
    const { firstSeq } = session;
    await this.#filling.get(session.roomId);
    if (session.firstSeq !== firstSeq || firstSeq === undefined || firstSeq <= 1) return;
    await this.#fetchHistory(session.roomId, firstSeq, count);
  }

  /** 폰에 저장된 이전 대화를 붙입니다. 저장된 것이 없으면 `false`입니다. */
  async #readOlder(session: RoomSession, limit = PAGE_EVENTS): Promise<boolean> {
    const { roomId } = session;
    const writer = this.#writer;
    // 아직 저장하지 않은 이벤트까지 읽어야 화면에 빈 곳이 생기지 않습니다.
    await writer?.settled();
    const range = writer?.range(roomId);
    // 캐시를 복구하는 중이면 끝난 뒤에 방을 다시 읽습니다.
    if (!writer || writer !== this.#writer || !range) return false;
    const beforeSeq = Math.min(session.firstSeq ?? Infinity, range.lastSeq + 1);
    try {
      const events = await readCachedEvents(this.#options.store, range, beforeSeq, limit);
      if (writer !== this.#writer) return false;
      session.prepend(beforeSeq - events.length, events);
      return events.length > 0;
    } catch (error) {
      if (writer !== this.#writer) return false;
      // 읽는 동안 오래된 이벤트가 정리됐거나 방이 새로 시작됐습니다.
      if (writer.range(roomId)?.firstSeq !== range.firstSeq) return this.#readOlder(session, limit);
      this.#recover(error);
      return false;
    }
  }

  #isEmptyRoom(roomId: string): boolean {
    const summary = this.#state.get().snapshot?.rooms.find(({ id }) => id === roomId);
    if (summary) return summary.lastSeq === 0;
    // 보내지 못한 첫 메시지만 있는 방입니다.
    return this.outbox
      .getMessages()
      .some((message) => message.roomId === roomId && message.newRoom);
  }

  #hasRoom(roomId: string): boolean {
    return this.#state.get().snapshot?.rooms.some(({ id }) => id === roomId) ?? false;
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
            tr(
              '대화를 폰에 저장하지 못했습니다. 저장 공간을 확인하고 앱을 다시 켜 주세요.',
              'Couldn’t save chats on your phone. Check the free storage and reopen the app.',
            ),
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
    await this.#loadReads(cache);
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
    throw new AppErrorException(
      createAppError('PC_OFFLINE', tr('PC와 연결되지 않았습니다.', 'Not connected to your PC.')),
    );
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
/** 첫 안 읽은 메시지 위에 함께 보여 줄 이전 대화의 이벤트 수입니다. */
const LEAD_EVENTS = 20;

type NewRequest = ExecutableRequest extends infer R
  ? R extends ExecutableRequest
    ? Omit<R, 'id'>
    : never
  : never;
