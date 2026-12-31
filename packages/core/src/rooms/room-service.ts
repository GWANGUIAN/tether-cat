import { randomUUID } from 'node:crypto';
import { tr } from '@tethercat/i18n';
import {
  type AppError,
  AppErrorException,
  createAppError,
  emptyRoomState,
  type Ephemeral,
  type FileRef,
  type PendingRequest,
  type PermissionMode,
  type QuestionAnswers,
  reduceRoom,
  type RoomEvent,
  type RoomState,
  type UndoResult,
} from '@tethercat/protocol';
import type { AgentTool } from '../agent/agent-tool.js';
import type { ChangeStore } from '../changes/change-store.js';
import type { MyInfoService } from '../my-info/my-info-service.js';
import type { AgentInput, AgentRunner } from '../ports/agent-runner.js';
import type { BrowserPort } from '../ports/browser.js';
import type { ConnectorPort } from '../ports/connectors.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { Clock } from '../ports/clock.js';
import type { PathRules } from '../workspaces/path-rules.js';
import type { Room, RoomStore, SettingsStore } from '../ports/store.js';
import { BrowserWatch } from '../browser/browser-watch.js';
import {
  ActiveRun,
  type ActiveRunDeps,
  type ApprovalAnswer,
  type SecretAnswer,
  shutdownError,
} from './active-run.js';
import { hasEveryField, isValidAnswer } from './check-answers.js';
import { Attachments } from './attachments.js';
import { copyEvents } from './copy-events.js';
import { privateFolderId } from './room-folder.js';
import { describeMessage, RoomLog, toLastMessage } from './room-log.js';

export const MAX_CONCURRENT_RUNS = 2;
const DEFAULT_TITLE = tr('새 채팅', 'New chat');
const HISTORY_PAGE = 500;

export interface RoomServiceOptions {
  rooms: RoomStore;
  /** 앱을 다시 켜도 새 작업을 받지 않는 상태가 이어지게 합니다. */
  settings: SettingsStore;
  runner: AgentRunner;
  clock: Clock;
  pathRules: PathRules;
  tools: readonly AgentTool[];
  roomTools?: ActiveRunDeps['roomTools'];
  /** 결과로 보여 줄 파일을 보관합니다. */
  blobs: BlobStore;
  /** 작업이 바꾼 파일의 원래 내용을 보관합니다. */
  changes: ChangeStore;
  browser?: BrowserPort;
  /** 없으면 내 정보를 쓰지 않습니다. */
  myInfo?: MyInfoService;
  connectors?: ConnectorPort;
  findFolder: ActiveRunDeps['findFolder'];
  /** 등록한 폴더가 없는 방의 전용 폴더를 지웁니다. 이미 없으면 아무 일도 하지 않습니다. */
  deletePrivateFolder: (folderId: string) => Promise<void>;
  /** 저장한 뒤에 순번대로 부릅니다. */
  onEvent: (event: RoomEvent) => void;
  /** 다른 방의 대화를 복사해 채운 방입니다. 새로 생긴 일이 아니므로 이벤트마다 알리지 않습니다. */
  onForked: (roomId: string) => void;
  onEphemeral: (item: Ephemeral) => void;
  /** 예상하지 못한 오류입니다. 진단 로그에 남깁니다. */
  onError: (error: unknown) => void;
}

export interface NewRoomOptions {
  /** 폰이 정한 ID입니다. 이미 있는 방이면 새로 만들지 않고 그 방을 돌려줍니다. */
  id?: string;
  workspaceId?: string;
  permissionMode: PermissionMode;
  connectorIds: string[];
  model?: string;
}

export interface RoomUpdate {
  title?: string;
  pinned?: boolean;
  archived?: boolean;
  permissionMode?: PermissionMode;
  connectorIds?: string[];
  model?: string;
}

export interface ForkOptions {
  roomId: string;
  /** 새 방의 마지막이 될 답변입니다. */
  messageId: string;
  /** 폰이 정한 ID입니다. 이미 있는 방이면 새로 만들지 않습니다. */
  newRoomId: string;
}

export interface OutgoingMessage {
  roomId: string;
  text: string;
  attachments?: readonly FileRef[];
  clientMessageId: string;
  delivery: 'next' | 'now';
  /** 예약이 보냅니다. 지난 회차의 대화가 쌓여 한도를 더 쓰지 않게 새 대화로 시작합니다. */
  scheduled?: true;
}

/** 지금 하고 있는 일의 수입니다. */
export interface WorkSummary {
  running: number;
  /** 시작을 기다리는 작업입니다. */
  queued: number;
  /** 사용자의 승인을 기다리는 요청입니다. */
  approvals: number;
  /** 새 작업을 시작하지 않습니다. */
  paused: boolean;
}

export interface UndoFilesOptions {
  runId: string;
  /** `files.changed`에 있는 위치입니다. */
  paths: readonly string[];
  overwrite: boolean;
}

/** 채팅방을 만들고 바꾸며, 방마다 하나씩 작업을 실행합니다. 쓰기 전에 `recover`를 한 번 부릅니다. */
export class RoomService {
  readonly #options: RoomServiceOptions;
  readonly #rooms: RoomStore;
  readonly #log: RoomLog;
  readonly #attachments: Attachments;
  /** 폰이 보고 있는 브라우저 화면입니다. */
  readonly watch: BrowserWatch;
  readonly #active = new Map<string, ActiveRun>();
  /** 자리가 나기를 기다리는 방입니다. 먼저 온 순서입니다. */
  readonly #queue: string[] = [];
  /** 답을 기다리는 요청입니다. 기다리는 작업이 메모리에만 있으므로 함께 메모리에 둡니다. */
  readonly #pending = new Map<string, PendingRequest>();
  /** 지우는 중인 방입니다. 새 메시지를 받지 않습니다. */
  readonly #deleting = new Map<string, Promise<void>>();
  /** 첨부를 받거나 앞 작업의 마무리를 기다리느라 아직 기록하지 못한 메시지입니다. */
  readonly #receiving = new Map<string, Set<Promise<void>>>();
  #stopped = false;

  constructor(options: RoomServiceOptions) {
    this.#options = options;
    this.#rooms = options.rooms;
    this.#log = new RoomLog(options.rooms, options.clock, (event) => {
      this.#trackPending(event);
      options.onEvent(event);
    });
    this.#attachments = new Attachments(options.blobs, options.pathRules);
    this.watch = new BrowserWatch({
      clock: options.clock,
      capture: async (roomId) => {
        const run = this.#active.get(roomId);
        const data = await run?.captureBrowser();
        return run && data && { runId: run.id, data };
      },
      onFrame: options.onEphemeral,
      onError: options.onError,
    });
  }

  /**
   * 앱이 갑자기 꺼져 남은 작업을 중단된 것으로 정리합니다. 저절로 다시 실행하지 않습니다. 새 작업을
   * 받지 않는 동안 온 메시지는 시작한 적이 없으므로 계속 보관합니다.
   */
  recover(): void {
    const held: { roomId: string; since: number }[] = [];
    // 오래된 방부터 봅니다. 같은 순간에 온 메시지도 먼저 온 순서를 지킵니다.
    for (const room of this.#rooms.list().toReversed()) {
      if (!['queued', 'running', 'waiting'].includes(room.status)) continue;
      if (room.status === 'queued' && this.#isPaused) {
        held.push({ roomId: room.id, since: this.#queuedSince(room.id) });
        continue;
      }
      const run = Object.values(this.#replay(room.id).runs).findLast(
        ({ status }) => status === 'running',
      );
      this.#finishWithoutRun(room.id, {
        ...(run && { runId: run.id, startedAt: run.startedAt, stepCount: run.steps.length }),
        error: shutdownError(),
      });
    }
    this.#queue.push(...held.toSorted((a, b) => a.since - b.since).map(({ roomId }) => roomId));
  }

  work(): WorkSummary {
    return {
      running: this.#active.size,
      queued: this.#queue.length,
      approvals: this.pendingRequests().filter(({ type }) => type === 'approval.requested').length,
      paused: this.#isPaused,
    };
  }

  /** 켜면 하던 작업만 계속하고, 끄면 그동안 온 메시지를 먼저 온 순서대로 시작합니다. */
  setPaused(paused: boolean): void {
    this.#options.settings.update({ newRunsPaused: paused });
    this.#startNext();
  }

  create({
    id = randomUUID(),
    workspaceId,
    permissionMode,
    connectorIds,
    model,
  }: NewRoomOptions): Room {
    const existing = this.#rooms.get(id);
    if (existing) return existing;
    this.#rooms.create({
      id,
      title: DEFAULT_TITLE,
      updatedAt: this.#options.clock.now(),
      pinned: false,
      archived: false,
      permissionMode,
      connectorIds,
      ...(workspaceId !== undefined && { workspaceId }),
      ...(model !== undefined && { model }),
    });
    return this.#require(id);
  }

  /** 모델과 연동은 다음 실행부터, 권한은 하던 작업의 다음 도구부터 적용됩니다. */
  update(roomId: string, { title, ...changes }: RoomUpdate): void {
    if (title === undefined) this.#rooms.update(roomId, changes);
    else {
      this.#log.append(
        roomId,
        { type: 'room.renamed', title, source: 'user' },
        { ...changes, title, titleSource: 'user' },
      );
    }
  }

  /**
   * 어느 답변까지의 대화로 새 방을 만듭니다. 파일은 그때로 되돌아가지 않으며 두 방이 같은 폴더를 씁니다.
   * 그 뒤의 대화는 서로 영향을 주지 않습니다.
   */
  async fork({ roomId, messageId, newRoomId }: ForkOptions): Promise<Room> {
    const existing = this.#rooms.get(newRoomId);
    if (existing) return existing;
    const { sessionId, ...source } = this.#require(roomId);
    if (this.isBusy(roomId)) {
      throw failure(
        'INVALID_INPUT',
        tr(
          '작업이 끝난 뒤에 나눌 수 있습니다.',
          'You can branch the chat after the task finishes.',
        ),
      );
    }
    const events = this.#eventsUntil(roomId, messageId);
    const answer = events.at(-1);
    if (answer?.type !== 'message.assistant' || !answer.checkpoint || !sessionId) {
      throw unforkable();
    }
    const { runner, findFolder, clock } = this.#options;
    const folder = await findFolder(source);
    const { checkpoint } = answer;
    const fork = await runner.fork({ sessionId, folder, checkpoint });
    if (!fork) throw unforkable();
    try {
      // 나누는 동안 원래 방을 지웠을 수 있습니다.
      this.#require(roomId);
      const { title, permissionMode, connectorIds, workspaceId, model } = source;
      this.#rooms.create({
        id: newRoomId,
        title: tr(`${title} (분기)`, `${title} (branch)`),
        updatedAt: clock.now(),
        pinned: false,
        archived: false,
        permissionMode,
        connectorIds,
        folderId: privateFolderId(source),
        ...(workspaceId !== undefined && { workspaceId }),
        ...(model !== undefined && { model }),
      });
      const lastMessage = toLastMessage(answer);
      this.#rooms.append(newRoomId, copyEvents(events, fork.checkpoints), {
        status: 'done',
        titleSource: 'auto',
        sessionId: fork.sessionId,
        ...(lastMessage && { lastMessage }),
      });
    } catch (error) {
      this.#rooms.delete(newRoomId);
      await runner.deleteSession(fork.sessionId).catch(this.#options.onError);
      throw error;
    }
    this.#options.onForked(newRoomId);
    return this.#require(newRoomId);
  }

  #eventsUntil(roomId: string, eventId: string): RoomEvent[] {
    const events: RoomEvent[] = [];
    for (;;) {
      const page = this.#rooms.eventsAfter(roomId, events.length, HISTORY_PAGE);
      const end = page.findIndex(({ id }) => id === eventId);
      if (end !== -1) return [...events, ...page.slice(0, end + 1)];
      if (page.length === 0) return [];
      events.push(...page);
    }
  }

  /**
   * 방과 대화, 첨부 파일, 되돌리기용 원본, 에이전트의 기록을 모두 지웁니다. 하던 작업은 멈춥니다.
   * 사용자가 등록한 작업 폴더의 파일은 지우지 않습니다.
   */
  async delete(roomId: string): Promise<void> {
    const running = this.#deleting.get(roomId);
    if (running) return running;
    const { sessionId } = this.#require(roomId);
    const active = this.#active.get(roomId);
    active?.stop('user');
    this.#leaveQueue(roomId);
    const deletion = (async () => {
      await active?.finished;
      // 늦게 저장한 파일이 남지 않게 받던 메시지가 거부될 때까지 기다립니다.
      const receiving = this.#receiving.get(roomId);
      if (receiving) await Promise.allSettled(receiving);
      await this.#deleteRecords(roomId, this.#rooms.get(roomId)?.sessionId ?? sessionId);
    })().finally(() => this.#deleting.delete(roomId));
    this.#deleting.set(roomId, deletion);
    return deletion;
  }

  /** 방은 마지막에 지웁니다. 중간에 실패하면 방이 남아 있어 다시 지울 수 있습니다. */
  async #deleteRecords(roomId: string, sessionId: string | undefined): Promise<void> {
    const { runner, changes, blobs, deletePrivateFolder } = this.#options;
    if (sessionId !== undefined) await runner.deleteSession(sessionId);
    for (const runId of Object.keys(this.#replay(roomId).runs)) await changes.delete(runId);
    for (const blobId of this.#rooms.ownBlobs(roomId)) await blobs.delete(blobId);
    const folderId = privateFolderId(this.#rooms.get(roomId) ?? { id: roomId });
    const isShared = this.#rooms
      .list()
      .some((room) => room.id !== roomId && privateFolderId(room) === folderId);
    if (!isShared) await deletePrivateFolder(folderId);
    this.#rooms.delete(roomId);
  }

  /** 작업 중이거나 순서를 기다리고 있습니다. */
  isBusy(roomId: string): boolean {
    return this.#active.has(roomId) || this.#queue.includes(roomId);
  }

  /** 실행하지 못한 일을 대화에 남깁니다. 알림을 켠 폰에는 실패로 알립니다. */
  recordFailure(roomId: string, error: AppError): void {
    this.#finishWithoutRun(roomId, { status: 'failed', error });
  }

  /** 작업 중이면 그 작업에 반영하고, 아니면 새로 실행합니다. 저장한 뒤에 끝납니다. */
  async send(message: OutgoingMessage): Promise<void> {
    const { roomId } = message;
    const receiving = this.#receiving.get(roomId) ?? new Set();
    this.#receiving.set(roomId, receiving);
    const work = this.#receive(message);
    receiving.add(work);
    try {
      await work;
    } finally {
      receiving.delete(work);
      if (receiving.size === 0) this.#receiving.delete(roomId);
    }
  }

  async #receive({
    roomId,
    text,
    attachments = [],
    clientMessageId,
    delivery,
    scheduled,
  }: OutgoingMessage): Promise<void> {
    if (text.trim() === '' && attachments.length === 0)
      throw failure('INVALID_INPUT', tr('보낼 내용을 입력해 주세요.', 'Enter a message to send.'));
    const room = this.#require(roomId);
    const received =
      attachments.length === 0
        ? undefined
        : await this.#attachments.receive(await this.#options.findFolder(room), attachments);
    const input = {
      id: randomUUID(),
      text,
      ...received?.content,
      ...(scheduled && { scheduled }),
    };
    let loaded: AgentInput;
    let active: ActiveRun | undefined;
    let endedSession: string | undefined;
    try {
      loaded = await this.#attachments.load(input);
      active = this.#active.get(roomId);
      while (active && !active.accepting) {
        // 마무리하는 짧은 순간입니다. 실행이 끝난 뒤의 메시지로 기록해야 순서가 맞습니다.
        await active.finished;
        active = this.#active.get(roomId);
      }
      if (this.#stopped) {
        // 폰은 `PC_OFFLINE`이면 같은 ID로 다시 보내는데, PC는 그 ID의 결과를 이미 기록했습니다.
        throw failure(
          'RUN_FAILED',
          tr(
            'PC 앱이 꺼지고 있어 받지 못했습니다. 다시 보내 주세요.',
            'The PC app is closing and didn’t receive this. Please send it again.',
          ),
        );
      }
      if (scheduled && !active) {
        this.#cancelScheduled(roomId);
        endedSession = this.#require(roomId).sessionId;
      }
      this.#log.append(
        roomId,
        {
          type: 'message.user',
          id: input.id,
          text,
          attachments: [...attachments],
          clientMessageId,
        },
        {
          pendingInputs: [...this.#require(roomId).pendingInputs, input],
          // 보관한 방에서 다시 일을 시키면 승인 요청을 놓치지 않게 목록으로 꺼냅니다.
          archived: false,
          ...(!active && { status: 'queued' }),
          ...(endedSession !== undefined && { sessionId: null }),
        },
      );
    } catch (error) {
      await received?.discard();
      throw error;
    }
    if (active) active.send(loaded, delivery);
    else {
      if (!this.#queue.includes(roomId)) this.#queue.push(roomId);
      this.#startNext();
    }
    if (endedSession !== undefined) {
      // 남아도 다시 쓰이지 않으므로 실패해도 새 작업은 그대로 합니다.
      await this.#options.runner.deleteSession(endedSession).catch(this.#options.onError);
    }
  }

  /** 지난 회차에 전달하지 못한 지시가 이번 회차와 함께 두 번 전달되지 않게 합니다. */
  #cancelScheduled(roomId: string): void {
    for (const { id, scheduled } of this.#require(roomId).pendingInputs) {
      if (scheduled) this.cancelMessage(roomId, id);
    }
  }

  /** 실행이 끝났는데도 에이전트가 읽지 못한 지시를 뺍니다. 다음 메시지와 함께 전달되지 않습니다. */
  cancelMessage(roomId: string, messageId: string): void {
    const { pendingInputs } = this.#require(roomId);
    const isPending = pendingInputs.some(({ id }) => id === messageId);
    // SDK에는 이미 넘긴 지시를 하나씩 빼는 방법이 없습니다(ADR 0006).
    if (!isPending || this.isBusy(roomId)) {
      throw failure(
        'REQUEST_EXPIRED',
        tr('이미 전달돼 취소할 수 없습니다.', 'It was already delivered and can’t be canceled.'),
      );
    }
    this.#log.append(
      roomId,
      { type: 'message.cancelled', messageId },
      { pendingInputs: pendingInputs.filter(({ id }) => id !== messageId) },
    );
  }

  /** `runId`가 지금 실행과 다르면 이미 끝난 실행이므로 아무 일도 하지 않습니다. */
  async interrupt(roomId: string, runId?: string): Promise<void> {
    this.#require(roomId);
    const active = this.#active.get(roomId);
    if (active) {
      if (runId !== undefined && runId !== active.id) return;
      active.stop('user');
      await active.finished;
      return;
    }
    if (runId === undefined) this.#leaveQueue(roomId);
  }

  /** 순서를 기다리던 작업을 시작하지 않고 닫습니다. */
  #leaveQueue(roomId: string): void {
    const position = this.#queue.indexOf(roomId);
    if (position === -1) return;
    this.#queue.splice(position, 1);
    this.#finishWithoutRun(roomId, {});
  }

  /** 모든 작업을 멈춥니다. 새 작업을 받지 않는 동안 보관한 메시지는 그대로 둡니다. */
  async interruptAll(): Promise<void> {
    if (!this.#isPaused) {
      // 먼저 비우지 않으면 멈춘 자리에서 다음 작업이 시작됩니다.
      for (const roomId of this.#queue.splice(0)) this.#finishWithoutRun(roomId, {});
    }
    const running = [...this.#active.values()];
    for (const run of running) run.stop('user');
    await Promise.all(running.map((run) => run.finished));
  }

  /** 지금 쓰고 있는 답변입니다. 저장된 이벤트에는 아직 없습니다. */
  currentAnswers(): Ephemeral[] {
    return [...this.#active.values()].flatMap(({ answer }) => (answer ? [answer] : []));
  }

  /** 사용자의 답을 기다리는 요청입니다. 먼저 온 순서입니다. */
  pendingRequests(): PendingRequest[] {
    return [...this.#pending.values()];
  }

  /** 이미 처리했거나 기다리지 않는 요청이면 `REQUEST_EXPIRED`입니다. */
  respondToApproval(requestId: string, answer: ApprovalAnswer): void {
    const request = this.#pending.get(requestId);
    if (request?.type !== 'approval.requested') throw requestExpired();
    const isTooBroad =
      answer.outcome === 'allowed' &&
      ((answer.allowedEdits && !request.canAllowEdits) ||
        (answer.allowedSite && !request.canAllowSite));
    if (isTooBroad) {
      throw failure(
        'INVALID_INPUT',
        tr(
          '이 요청은 한 번씩만 허용할 수 있습니다.',
          'This request can only be allowed once at a time.',
        ),
      );
    }
    for (const run of this.#active.values()) if (run.respondToApproval(requestId, answer)) return;
    throw requestExpired();
  }

  /** 작업이 바꾼 파일을 되돌립니다. 작업 뒤에 바뀐 파일이 있으면 `overwrite` 없이는 바꾸지 않습니다. */
  async undoFiles(
    roomId: string,
    { runId, paths, overwrite }: UndoFilesOptions,
  ): Promise<UndoResult> {
    const room = this.#require(roomId);
    if (this.isBusy(roomId))
      throw failure(
        'INVALID_INPUT',
        tr('작업이 끝난 뒤에 되돌릴 수 있습니다.', 'You can undo after the task finishes.'),
      );
    const changed = this.#replay(roomId).items.find(
      (item) => item.kind === 'files' && item.runId === runId,
    );
    // 다른 방의 작업은 되돌릴 수 없습니다.
    if (!changed)
      throw failure(
        'NOT_FOUND',
        tr('바뀐 파일의 기록을 찾지 못했습니다.', 'Couldn’t find the record of changed files.'),
      );
    const folder = await this.#options.findFolder(room);
    if (this.isBusy(roomId))
      throw failure(
        'INVALID_INPUT',
        tr('작업이 끝난 뒤에 되돌릴 수 있습니다.', 'You can undo after the task finishes.'),
      );
    return this.#options.changes.undo({ runId, folder, paths, overwrite }, (undone) => {
      this.#log.append(roomId, { type: 'files.undone', runId, paths: undone });
    });
  }

  /** 답을 받은 작업은 멈췄던 곳부터 이어 갑니다. */
  respondToQuestions(requestId: string, answers: QuestionAnswers): void {
    const request = this.#pending.get(requestId);
    if (request?.type !== 'question.requested') throw requestExpired();
    if (!isValidAnswer(request.questions, answers)) {
      throw failure(
        'INVALID_INPUT',
        tr('모든 질문에 답해 주세요.', 'Please answer every question.'),
      );
    }
    for (const run of this.#active.values()) {
      if (run.respondToQuestions(requestId, answers)) return;
    }
    throw requestExpired();
  }

  /** 폰에서 입력한 로그인 값을 기다리던 도구에 바로 넘깁니다. 저장하거나 기록하지 않습니다. */
  respondToSecrets(requestId: string, answer: SecretAnswer): void {
    const request = this.#pending.get(requestId);
    if (request?.type !== 'secret.requested') throw requestExpired();
    if (answer.outcome === 'submitted' && !hasEveryField(request.fields, answer.values)) {
      throw failure('INVALID_INPUT', tr('모든 칸을 입력해 주세요.', 'Please fill in every field.'));
    }
    for (const run of this.#active.values()) if (run.respondToSecrets(requestId, answer)) return;
    throw requestExpired();
  }

  /** 실행 중인 작업을 멈추고 기록이 끝나기를 기다립니다. */
  async stop(): Promise<void> {
    this.#stopped = true;
    this.watch.stop();
    // 보관한 메시지는 다시 켠 뒤에도 이어서 기다립니다.
    if (!this.#isPaused) {
      for (const roomId of this.#queue.splice(0)) {
        this.#finishWithoutRun(roomId, { error: shutdownError() });
      }
    }
    const running = [...this.#active.values()];
    for (const run of running) run.stop('shutdown');
    await Promise.all(running.map((run) => run.finished));
  }

  get #isPaused(): boolean {
    return this.#options.settings.get().newRunsPaused;
  }

  /** 마지막 실행이 끝난 뒤 처음 온 메시지의 시각입니다. */
  #queuedSince(roomId: string): number {
    let since: number | undefined;
    for (let seq = 0; ;) {
      const events = this.#rooms.eventsAfter(roomId, seq, HISTORY_PAGE);
      for (const event of events) {
        if (event.type === 'run.finished') since = undefined;
        else if (event.type === 'message.user') since ??= event.ts;
        seq = event.seq;
      }
      if (events.length === 0) return since ?? 0;
    }
  }

  #trackPending(event: RoomEvent): void {
    if (
      event.type === 'approval.requested' ||
      event.type === 'question.requested' ||
      event.type === 'secret.requested'
    ) {
      this.#pending.set(event.requestId, event);
    } else if (event.type === 'request.resolved') {
      this.#pending.delete(event.requestId);
    }
  }

  #startNext(): void {
    while (!this.#stopped && !this.#isPaused && this.#active.size < MAX_CONCURRENT_RUNS) {
      const roomId = this.#queue.shift();
      if (roomId === undefined) return;
      const run = new ActiveRun(roomId, {
        ...this.#options,
        log: this.#log,
        attachments: this.#attachments,
      });
      this.#active.set(roomId, run);
      this.#finish(roomId, run).catch(this.#options.onError);
    }
  }

  async #finish(roomId: string, run: ActiveRun): Promise<void> {
    const status = await run.finished;
    this.#active.delete(roomId);
    this.#startNext();
    if (status === 'done') await this.#ensureTitle(roomId);
  }

  /** 첫 작업이 끝났는데도 제목이 없으면 만듭니다. */
  async #ensureTitle(roomId: string): Promise<void> {
    if (this.#stopped || this.#rooms.get(roomId)?.titleSource !== 'default') return;
    const first = this.#replay(roomId).items.find((item) => item.kind === 'user');
    if (!first) return;
    const title = await this.#options.runner.createTitle(describeMessage(first));
    // 만드는 동안 사용자가 이름을 바꿨을 수 있습니다.
    if (!title || this.#stopped || this.#rooms.get(roomId)?.titleSource !== 'default') return;
    this.#log.append(
      roomId,
      { type: 'room.renamed', title, source: 'auto' },
      { title, titleSource: 'auto' },
    );
  }

  /** 실행한 적이 없거나 실행을 잃어버린 작업을 닫습니다. */
  #finishWithoutRun(
    roomId: string,
    {
      runId = randomUUID(),
      startedAt,
      stepCount = 0,
      status = 'interrupted',
      error,
    }: {
      runId?: string;
      startedAt?: number;
      stepCount?: number;
      status?: 'interrupted' | 'failed';
      error?: AppError;
    },
  ): void {
    const { updatedAt } = this.#require(roomId);
    this.#log.append(
      roomId,
      {
        type: 'run.finished',
        runId,
        status,
        // 언제 꺼졌는지는 모르므로 마지막 기록까지의 시간으로 봅니다.
        durationMs: Math.max(0, updatedAt - (startedAt ?? updatedAt)),
        stepCount,
        ...(error && { error }),
      },
      { status },
    );
  }

  #replay(roomId: string): RoomState {
    let state = emptyRoomState;
    for (;;) {
      const events = this.#rooms.eventsAfter(roomId, state.lastSeq, HISTORY_PAGE);
      if (events.length === 0) return state;
      state = reduceRoom(events, state);
    }
  }

  #require(roomId: string): Room {
    const room = this.#deleting.has(roomId) ? undefined : this.#rooms.get(roomId);
    if (!room)
      throw failure('NOT_FOUND', tr('채팅방을 찾지 못했습니다.', 'Couldn’t find the chat.'));
    return room;
  }
}

const unforkable = () =>
  failure(
    'NOT_FOUND',
    tr(
      '이 답변의 기록이 남아 있지 않아 나눌 수 없습니다.',
      'There’s no record of this reply, so the chat can’t be branched here.',
    ),
  );

const requestExpired = () =>
  failure(
    'REQUEST_EXPIRED',
    tr(
      '이미 처리했거나 시간이 지난 요청입니다.',
      'This request was already handled or has expired.',
    ),
  );

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}
