import type { PushSupport, PushTarget, Release } from '@tethercat/protocol/relay';
import type { ClientLink, LinkEvents } from '@tethercat/client';
import { createId, type ExecutableRequest } from '@tethercat/link';
import {
  type AppError,
  AppErrorException,
  createAppError,
  type MyInfo,
  type NotificationSettings,
  type PendingRequest,
  type ReceivedRoomEvent,
  type PermissionMode,
  type RoomEvent,
  type RoomStatus,
  type RoomSummary,
  type ScheduleRun,
  type ScheduleSummary,
  type SearchHit,
  nextOccurrence,
  reduceRoom,
  type Snapshot,
  type UndoResult,
  type UsageLimit,
} from '@tethercat/protocol';

type EventInput = RoomEvent extends infer E
  ? E extends RoomEvent
    ? Omit<E, 'roomId' | 'seq' | 'id' | 'ts'> & { id?: string; ts?: number }
    : never
  : never;

interface FakeRoom {
  title: string;
  events: RoomEvent[];
  workspaceId?: string;
  pinned?: boolean;
  archived: boolean;
  permissionMode: PermissionMode;
  connectorIds?: string[];
  contextPercent?: number;
}

/** 처음 연결한 방에서 보내는 최근 이벤트의 앞은 이력으로 요청해야 합니다. */
const PAGE = 50;
const CHUNK = 192 * 1024;

export const LOGIN_LINK = 'https://login.example.com/authorize';
export const LOGIN_STATE = 'state-from-pc-0123456789';
export const LOGIN_CODE = 'ABCD-1234';
export const CONNECTOR_LINK = 'https://claude.ai/customize/connectors?needed=docs';

/** 화면을 시험하는 PC입니다. 암호화와 전송은 `packages/link`에서 시험합니다. */
export class FakePc {
  readonly id = createId();
  /** 이름 바꾸기를 모르는 이전 버전이면 `undefined`로 바꿉니다. */
  computerName: string | undefined = '컴퓨터';
  name: string;
  readonly rooms = new Map<string, FakeRoom>();
  readonly requests: ExecutableRequest[] = [];
  /** 폰이 보고 있다고 알린 방입니다. */
  viewing: string | undefined;
  /** 폰이 알려 준 알림 설정입니다. */
  notifications: NotificationSettings | undefined;
  /** 알림의 `ref`와 그 방입니다. */
  readonly refs = new Map<string, string>();
  pendingRequests: PendingRequest[] = [];
  pushSupport: PushSupport = { fcm: true };
  pushTarget: PushTarget | undefined;
  /** 다음 되돌리기의 결과입니다. */
  undoResults: UndoResult[] = [];
  /** 폰에서 등록한 내 정보입니다. */
  myInfo: MyInfo = { enabled: true, values: {}, sites: [], uses: [] };
  usage: UsageLimit[] = [];
  /** 배포한 새 버전입니다. */
  release: Release | undefined;
  readonly workspaces: Snapshot['workspaces'] = [];
  readonly connectors: Snapshot['connectors'] = [];
  /** claude.ai에서 PC와 같은 계정으로 승인했습니다. */
  isApproved = false;
  templates: Snapshot['templates'] = [];
  schedules: Snapshot['schedules'] = [];
  scheduleRuns: ScheduleRun[] = [];
  /** 새 작업을 받지 않습니다. */
  paused = false;
  /** `false`면 권한 `auto`를 모르는 이전 버전의 PC입니다. */
  autoMode = true;
  /** 받은 메시지를 바로 대화에 넣습니다. */
  autoReceive = true;
  failNext: AppErrorException | undefined;
  /** 폰이 받을 수 있는 파일입니다. */
  readonly files = new Map<string, Uint8Array>();
  /** 파일 조각 하나를 보내기 전에 기다립니다. */
  beforeChunk: () => Promise<void> = async () => {};
  /** 이전 대화를 달라는 요청에 `releaseHistory`를 부를 때까지 답하지 않습니다. */
  holdHistory = false;
  /** `holdHistory` 때문에 답을 기다리는 요청이 있습니다. */
  isHoldingHistory = false;
  #held = Promise.withResolvers<void>();
  #link: LinkEvents | undefined;
  #online = false;
  /** 폰에 보낸 방별 마지막 순번입니다. */
  #sent = new Map<string, number>();
  #now = Date.now() - 60 * 60_000;

  constructor(name = '내 PC') {
    this.name = name;
  }

  readonly openLink = (events: LinkEvents): ClientLink => {
    this.#link = events;
    this.#sent = new Map(Object.entries(events.cursors));
    return {
      start: () => events.onStateChange({ status: 'connecting' }),
      stop: () => {
        this.#online = false;
        this.#link = undefined;
      },
      reconnectNow: () => {},
      request: async (request, schema) => schema.parse(await this.#execute(request)),
      readBlobChunk: (blobId, offset) => this.#readChunk(blobId, offset),
      relay: {
        readPushSupport: async () => this.pushSupport,
        setPushTarget: async (target) => {
          this.pushTarget = target;
        },
        updates: {
          readRelease: async () => this.release,
          downloadRequest: (platform, version) => ({ url: `${platform}/${version}`, body: '{}' }),
        },
      },
    };
  };

  /** 폰이 연결을 열어 `connect`를 부를 수 있습니다. */
  get isOpened(): boolean {
    return this.#link !== undefined;
  }

  /** 폰과 이어져 놓친 이벤트와 상태를 보냅니다. */
  connect(): void {
    const link = this.#link;
    if (!link) throw new Error('폰이 연결을 열지 않았습니다.');
    this.#online = true;
    link.onStateChange({ status: 'online' });
    for (const [roomId, { events }] of this.rooms) {
      if (!this.#sent.has(roomId)) {
        this.#sent.set(roomId, events.length);
        link.onRoomStart(roomId, events.length);
      }
      this.#flush(roomId);
    }
    link.onSnapshot(this.#snapshot());
  }

  disconnect(): void {
    this.#online = false;
    this.#link?.onStateChange({ status: 'connecting' });
  }

  /** PC에서 이 폰을 해제합니다. */
  revoke(): void {
    this.fail(createAppError('PAIRING_FAILED', '연결이 해제됐습니다.'));
  }

  /** 다시 시도해도 풀리지 않는 이유로 끊깁니다. */
  fail(error: AppError): void {
    this.#online = false;
    this.#link?.onStateChange({ status: 'failed', error });
  }

  /** PC 앱에서 이름을 바꿉니다. */
  rename(name: string): void {
    this.name = name === '' ? (this.computerName ?? '') : name;
    if (this.#online) this.#link?.onSnapshot(this.#snapshot());
  }

  /** 승인이나 답을 기다리는 일이 생깁니다. */
  wait(roomId: string, count: number): void {
    this.pendingRequests = Array.from({ length: count }, (_, i) => ({
      type: 'approval.requested',
      roomId,
      seq: i + 1,
      id: createId(),
      ts: this.#now,
      requestId: createId(),
      risk: 'command',
      title: '확인',
      preview: { facts: [], body: 'echo 1' },
      expiresAt: Date.now() + 600_000,
    }));
    this.#link?.onSnapshot(this.#snapshot());
  }

  releaseHistory(): void {
    this.holdHistory = false;
    this.isHoldingHistory = false;
    this.#held.resolve();
    this.#held = Promise.withResolvers();
  }

  addRoom({ title = '방', count = 0 }: { title?: string; count?: number } = {}): string {
    const roomId = createId();
    this.rooms.set(roomId, { title, events: [], archived: false, permissionMode: 'ask' });
    for (let i = 1; i <= count; i++) {
      if (i % 2 === 1) this.say(roomId, `질문 ${i}`);
      else this.answer(roomId, `답변 ${i}\n\n${'내용이 이어집니다. '.repeat((i % 7) + 1)}`);
    }
    return roomId;
  }

  add(roomId: string, input: EventInput): string {
    const { events } = this.#room(roomId);
    const id = input.id ?? createId();
    this.#now = Math.max(this.#now + 1000, 0);
    events.push({ ts: this.#now, ...input, roomId, seq: events.length + 1, id });
    if (this.#online) {
      this.#flush(roomId);
      this.#link?.onSnapshot(this.#snapshot());
    }
    return id;
  }

  /** 이미 읽은 사용자의 메시지입니다. */
  say(roomId: string, text: string): void {
    const messageId = this.add(roomId, {
      type: 'message.user',
      text,
      attachments: [],
      clientMessageId: createId(),
    });
    this.add(roomId, { type: 'message.received', messageId });
  }

  answer(roomId: string, markdown: string, id = createId(), checkpoint?: string): string {
    const answer = { type: 'message.assistant', markdown, id } as const;
    return this.add(roomId, { ...answer, ...(checkpoint !== undefined && { checkpoint }) });
  }

  startRun(roomId: string, trigger: 'user' | 'schedule' = 'user'): string {
    const runId = createId();
    this.add(roomId, { type: 'run.started', runId, trigger });
    return runId;
  }

  finishRun(roomId: string, runId: string, status: 'done' | 'interrupted' | 'failed' = 'done') {
    this.add(roomId, {
      type: 'run.finished',
      runId,
      status,
      durationMs: 3600_000,
      stepCount: 0,
      ...(status === 'failed' && {
        error: { code: 'USAGE_LIMIT', message: '사용 한도에 도달했습니다.', retryable: true },
      }),
    });
  }

  /** 작업이 쓰는 브라우저의 지금 화면을 보냅니다. */
  showBrowser(roomId: string, runId: string, image: Uint8Array): void {
    const blobId = createId();
    this.files.set(blobId, image);
    this.#link?.onEphemeral([{ kind: 'browser.frame', roomId, runId, blobId }]);
  }

  /** 저장하지 않고 화면에만 보내는, 쓰는 중인 답변입니다. */
  write(roomId: string, runId: string, messageId: string, offset: number, text: string): void {
    this.#link?.onEphemeral([{ kind: 'text.delta', roomId, runId, messageId, offset, text }]);
  }

  /** PC에서 연동의 상태가 바뀝니다. */
  changeConnector(id: string, changes: Partial<Snapshot['connectors'][number]>): void {
    const index = this.connectors.findIndex((connector) => connector.id === id);
    const connector = this.connectors[index];
    if (!connector) throw new Error('연동이 없습니다.');
    this.connectors[index] = { ...connector, ...changes };
    this.#link?.onSnapshot(this.#snapshot());
  }

  /** 예약의 상태가 바뀝니다. */
  changeSchedule(id: string, changes: Partial<ScheduleSummary>): void {
    this.schedules = this.schedules.map((schedule) =>
      schedule.id === id ? { ...schedule, ...changes } : schedule,
    );
    this.#link?.onSnapshot(this.#snapshot());
  }

  sent(): string[] {
    return this.requests.flatMap((request) =>
      request.type === 'message.send' ? [request.text] : [],
    );
  }

  #room(roomId: string): FakeRoom {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error('방이 없습니다.');
    return room;
  }

  #flush(roomId: string): void {
    const { events } = this.#room(roomId);
    for (const event of events.slice(this.#sent.get(roomId) ?? 0)) this.#link?.onEvent(event);
    this.#sent.set(roomId, events.length);
  }

  #snapshot(): Snapshot {
    return {
      rooms: [...this.rooms].map(([id, room]) => summaryOf(id, room)),
      workspaces: this.workspaces,
      connectors: this.connectors,
      templates: this.templates,
      schedules: this.schedules,
      pendingRequests: this.pendingRequests,
      pc: {
        name: this.name,
        ...(this.computerName !== undefined && { computerName: this.computerName }),
        claude: 'ready',
        browser: 'ready',
        paused: this.paused,
        ...(this.autoMode && { autoMode: true }),
      },
    };
  }

  async #readChunk(blobId: string, offset: number) {
    await this.beforeChunk();
    const data = this.files.get(blobId);
    if (!data) throw new AppErrorException(createAppError('NOT_FOUND', '파일이 없습니다.'));
    const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(data));
    return {
      type: 'blob.chunk' as const,
      requestId: createId(),
      blobId,
      data: data.slice(offset, offset + CHUNK),
      offset,
      totalSize: data.length,
      sha256: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
        '',
      ),
    };
  }

  async #execute(request: ExecutableRequest): Promise<unknown> {
    if (request.type === 'room.view') {
      this.viewing = request.roomId;
      return null;
    }
    if (request.type === 'notification.update') {
      this.notifications = request.settings;
      return null;
    }
    this.requests.push(request);
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = undefined;
      throw error;
    }
    switch (request.type) {
      case 'room.create':
        this.rooms.set(request.roomId, {
          title: '새 채팅',
          events: [],
          archived: false,
          permissionMode: request.permissionMode,
          connectorIds: request.connectorIds,
          ...(request.workspaceId !== undefined && { workspaceId: request.workspaceId }),
        });
        this.#sent.set(request.roomId, 0);
        this.#link?.onRoomStart(request.roomId, 0);
        this.#link?.onSnapshot(this.#snapshot());
        return null;
      case 'pc.rename':
        this.rename(request.name);
        return null;
      case 'usage.read':
        return { limits: this.usage };
      case 'message.send':
        if (this.autoReceive) {
          this.add(request.roomId, {
            type: 'message.user',
            text: request.text,
            attachments: request.attachments,
            clientMessageId: request.id,
          });
        }
        return null;
      case 'file.write': {
        await this.beforeChunk();
        const { blobId, offset, totalSize, data } = request;
        const received = this.files.get(blobId) ?? new Uint8Array();
        if (offset === received.length && received.length < totalSize) {
          const next = new Uint8Array(offset + data.length);
          next.set(received);
          next.set(data, offset);
          this.files.set(blobId, next);
        }
        return { received: this.files.get(blobId)?.length ?? 0 };
      }
      case 'message.cancel':
        this.add(request.roomId, { type: 'message.cancelled', messageId: request.messageId });
        return null;
      case 'room.update': {
        const room = this.#room(request.roomId);
        room.title = request.title ?? room.title;
        room.pinned = request.pinned ?? room.pinned ?? false;
        room.archived = request.archived ?? room.archived;
        room.permissionMode = request.permissionMode ?? room.permissionMode;
        room.connectorIds = request.connectorIds ?? room.connectorIds ?? [];
        this.#link?.onSnapshot(this.#snapshot());
        return null;
      }
      case 'room.fork': {
        const { title, events } = this.#room(request.roomId);
        const end = events.findIndex(({ id }) => id === request.messageId) + 1;
        this.rooms.set(request.newRoomId, {
          title: `${title} (분기)`,
          events: [],
          archived: false,
          permissionMode: 'ask',
        });
        for (const { roomId: _, seq: __, id: ___, ...event } of events.slice(0, end))
          this.add(request.newRoomId, event);
        return { lastSeq: end };
      }
      case 'room.delete':
        this.#room(request.roomId);
        this.rooms.delete(request.roomId);
        this.#sent.delete(request.roomId);
        this.#link?.onSnapshot(this.#snapshot());
        return null;
      case 'room.history': {
        if (this.holdHistory) {
          this.isHoldingHistory = true;
          await this.#held.promise;
        }
        const end = request.beforeSeq - 1;
        const limit = Math.min(request.limit, PAGE);
        return { events: this.#room(request.roomId).events.slice(Math.max(0, end - limit), end) };
      }
      case 'room.search': {
        const hits = [...this.rooms].flatMap(([roomId, { events }]) =>
          events.flatMap((event): SearchHit[] => {
            const text =
              event.type === 'message.user'
                ? event.text
                : event.type === 'message.assistant'
                  ? event.markdown
                  : '';
            if (!text.includes(request.query)) return [];
            const from = event.type === 'message.user' ? 'user' : 'assistant';
            return [{ roomId, seq: event.seq, ts: event.ts, from, snippet: text }];
          }),
        );
        return { hits: hits.toReversed().slice(0, request.limit) };
      }
      case 'files.undo': {
        const result = this.undoResults.shift() ?? { status: 'done', failed: [] };
        const { roomId, runId, paths } = request;
        if (result.status === 'done') this.add(roomId, { type: 'files.undone', runId, paths });
        return result;
      }
      case 'notification.open': {
        const roomId = this.refs.get(request.ref);
        if (roomId !== undefined) return { roomId };
        throw new AppErrorException(createAppError('NOT_FOUND', '이미 지워진 작업입니다.'));
      }
      case 'my_info.read':
        return this.myInfo;
      case 'my_info.save':
        this.myInfo = { ...this.myInfo, values: { ...this.myInfo.values, ...request.values } };
        return null;
      case 'my_info.delete': {
        const values = { ...this.myInfo.values };
        for (const item of request.items) delete values[item];
        this.myInfo = { ...this.myInfo, values };
        return null;
      }
      case 'my_info.set_enabled':
        this.myInfo = { ...this.myInfo, enabled: request.enabled };
        return null;
      case 'my_info.forget_site':
        this.myInfo = {
          ...this.myInfo,
          sites: this.myInfo.sites.filter((site) => site !== request.site),
        };
        return null;
      case 'connector.connect': {
        const { connectorId, method, openOn } = request;
        const methods = this.connectors.find(({ id }) => id === connectorId)?.methods;
        // 이전 버전의 PC는 승인 화면을 알리지 않습니다.
        const { openOn: devices, phoneSignIn } = methods?.find(({ id }) => id === method) ?? {};
        const signIn = openOn === 'phone' || phoneSignIn === 'code' ? phoneSignIn : undefined;
        this.changeConnector(connectorId, {
          connecting: true,
          approval:
            devices && openOn
              ? { openOn, ...(signIn ? { signIn } : { account: 'so***@example.com' }) }
              : undefined,
        });
        return null;
      }
      case 'connector.link': {
        const connector = this.connectors.find(({ id }) => id === request.connectorId);
        const signIn = connector?.approval?.signIn;
        if (signIn === 'code') return { url: LOGIN_LINK, code: LOGIN_CODE };
        if (signIn === 'redirect') return { url: LOGIN_LINK, state: LOGIN_STATE };
        return { url: CONNECTOR_LINK };
      }
      case 'connector.finish':
        this.changeConnector(request.connectorId, {
          status: 'connected',
          connecting: false,
          approval: undefined,
        });
        return null;
      case 'connector.check':
        if (this.isApproved) {
          this.changeConnector(request.connectorId, {
            status: 'connected',
            connecting: false,
            approval: undefined,
          });
          return null;
        }
        throw new AppErrorException(
          createAppError(
            'CONNECTOR_NOT_FOUND_IN_ACCOUNT',
            'PC의 Claude 계정에서 연결을 찾지 못했어요.',
          ),
        );
      case 'connector.disconnect':
        this.changeConnector(request.connectorId, {
          status: 'disconnected',
          connecting: false,
          approval: undefined,
        });
        return null;
      case 'connector.test':
        return { ok: true, message: '연결됐습니다. 도구 3개를 쓸 수 있습니다.' };
      case 'template.save': {
        const others = this.templates.filter(({ id }) => id !== request.template.id);
        this.templates = [...others, request.template];
        this.#link?.onSnapshot(this.#snapshot());
        return null;
      }
      case 'template.delete':
        this.templates = this.templates.filter(({ id }) => id !== request.templateId);
        this.#link?.onSnapshot(this.#snapshot());
        return null;
      case 'schedule.save': {
        const { schedule } = request;
        const saved = this.schedules.find(({ id }) => id === schedule.id);
        const nextRunAt = nextOccurrence(schedule.timing, schedule.timeZone, Date.now());
        this.schedules = [
          ...this.schedules.filter(({ id }) => id !== schedule.id),
          {
            ...schedule,
            enabled: saved?.enabled ?? true,
            stopped: false,
            ...(nextRunAt !== undefined && { nextRunAt }),
          },
        ];
        this.#link?.onSnapshot(this.#snapshot());
        return null;
      }
      case 'schedule.delete':
        this.schedules = this.schedules.filter(({ id }) => id !== request.scheduleId);
        this.#link?.onSnapshot(this.#snapshot());
        return null;
      case 'schedule.set_enabled':
        this.changeSchedule(request.scheduleId, { enabled: request.enabled, stopped: false });
        return null;
      case 'schedule.history':
        return { runs: this.scheduleRuns };
      case 'schedule.run':
      case 'approval.respond':
      case 'question.respond':
      case 'secret.respond':
      case 'browser.watch':
      case 'run.interrupt':
        return null;
    }
  }
}

function summaryOf(
  id: string,
  {
    title,
    events,
    workspaceId,
    pinned = false,
    archived,
    permissionMode,
    connectorIds = [],
    contextPercent,
  }: FakeRoom,
): RoomSummary {
  const last = events.findLast(
    ({ type }) => type === 'message.user' || type === 'message.assistant',
  );
  return {
    id,
    title,
    status: statusOf(events),
    lastSeq: events.length,
    updatedAt: events.at(-1)?.ts ?? 0,
    pinned,
    archived,
    permissionMode,
    connectorIds,
    ...(workspaceId !== undefined && { workspaceId }),
    ...(contextPercent !== undefined && { contextPercent }),
    ...(last?.type === 'message.user' && {
      lastMessage: { from: 'user', text: last.text, ts: last.ts },
    }),
    ...(last?.type === 'message.assistant' && {
      lastMessage: { from: 'assistant', text: last.markdown.slice(0, 200), ts: last.ts },
    }),
  };
}

/** `say`로 넣은 메시지만 있으면 실행이 없어도 쉬는 방으로 봅니다. */
const statusOf = (events: readonly ReceivedRoomEvent[]): RoomStatus =>
  events.some(({ type }) => type === 'run.started') ? reduceRoom(events).status : 'idle';
