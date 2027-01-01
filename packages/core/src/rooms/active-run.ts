import { randomUUID } from 'node:crypto';
import {
  type AppError,
  AppErrorException,
  type Card,
  createAppError,
  type Ephemeral,
  type Fact,
  MY_INFO_ITEMS,
  type MyInfoItem,
  myInfoLabels,
  presentCard,
  type QuestionAnswers,
  type RunStatus,
} from '@tethercat/protocol';
import type { AgentTool } from '../agent/agent-tool.js';
import { type ApprovalContext, decideApproval } from '../approvals/decide-approval.js';
import { createPresentTool } from '../cards/present-tool.js';
import type { ChangeStore, RunChanges } from '../changes/change-store.js';
import { createGetMyInfoTool } from '../my-info/get-my-info-tool.js';
import type { MyInfoService } from '../my-info/my-info-service.js';
import type {
  AgentEvent,
  AgentInput,
  AgentRun,
  AgentRunner,
  AgentRunResult,
  Authorization,
  QuestionOutcome,
  QuestionRequest,
  ToolRequest,
} from '../ports/agent-runner.js';
import type {
  BrowserPort,
  BrowserSession,
  SecretOutcome,
  SecretRequest,
} from '../ports/browser.js';
import type { ConnectorPort, ConnectorSession } from '../ports/connectors.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { Clock } from '../ports/clock.js';
import type { Room, RoomChanges, RoomStore } from '../ports/store.js';
import {
  APPROVAL_TIMEOUT_MS,
  PendingRequests,
  QUESTION_TIMEOUT_MS,
  SECRET_TIMEOUT_MS,
  type Unanswered,
} from './pending-requests.js';
import type { Attachments } from './attachments.js';
import type { EventDraft, RoomLog } from './room-log.js';
import { t } from '../messages/index.js';

/** 응답을 기다리는 시간은 빼고 셉니다. */
export const RUN_TIMEOUT_MS = 30 * 60_000;
/** 멈춰 달라고 한 뒤 이 시간이 지나도 끝나지 않으면 강제로 끝냅니다. */
export const INTERRUPT_GRACE_MS = 10_000;
/** 앱을 끄거나 PC를 종료할 때는 오래 기다릴 수 없습니다. */
const SHUTDOWN_GRACE_MS = 3_000;

export interface ActiveRunDeps {
  rooms: RoomStore;
  log: RoomLog;
  runner: AgentRunner;
  clock: Clock;
  tools: readonly AgentTool[];
  /** 방의 설정을 알아야 하는 도구입니다. 실행마다 새로 만듭니다. */
  roomTools?: ((room: Room) => readonly AgentTool[]) | undefined;
  blobs: BlobStore;
  attachments: Attachments;
  changes: ChangeStore;
  /** 없으면 브라우저 도구를 주지 않습니다. */
  browser?: BrowserPort;
  /** 없으면 내 정보를 쓰지 않습니다. */
  myInfo?: MyInfoService;
  /** 없으면 연동 도구를 주지 않습니다. */
  connectors?: ConnectorPort;
  findFolder: (room: Room) => Promise<string>;
  onEphemeral: (item: Ephemeral) => void;
  /** 예상하지 못한 오류입니다. 진단 로그에 남깁니다. */
  onError: (error: unknown) => void;
}

/** 종류마다 따로 뺍니다. */
type WithoutRunId<T> = T extends unknown ? Omit<T, 'runId'> : never;

/** 승인 요청에 대한 사용자의 답입니다. */
export type ApprovalAnswer =
  /**
   * `allowedEdits`면 이번 작업의 나머지 편집도, `allowedSimilar`면 이번 작업 동안 같은 곳의 같은 일도,
   * `allowedSite`면 다음부터 그 사이트에 내 정보를 입력하는 것도 허용합니다.
   */
  | { outcome: 'allowed'; allowedEdits?: true; allowedSite?: true; allowedSimilar?: true }
  | { outcome: 'denied'; note?: string };
interface Answered {
  outcome: 'answered';
  answers: QuestionAnswers;
}

/** 폰이 보낸 로그인 값입니다. 이벤트에는 `outcome`만 남깁니다. */
export type SecretAnswer =
  Extract<SecretOutcome, { outcome: 'submitted' }> | { outcome: 'cancelled' };

type StopReason = 'user' | 'timeout' | 'shutdown';

/** 앱이 꺼져 끝난 작업입니다. 저절로 다시 실행하지 않고 사용자가 이어 가게 합니다. */
export const shutdownError = () =>
  createAppError('RUN_FAILED', t('rooms.task-stopped-because-pc-app'));

/** 방 하나의 실행 하나입니다. 에이전트의 이벤트를 방의 기록으로 바꾸고, 시간과 중단을 관리합니다. */
export class ActiveRun {
  readonly id = randomUUID();
  /** 기록까지 끝난 뒤에 끝납니다. 던지지 않습니다. */
  readonly finished: Promise<RunStatus>;
  readonly #roomId: string;
  readonly #deps: ActiveRunDeps;
  readonly #approvals: PendingRequests<ApprovalAnswer>;
  readonly #questions: PendingRequests<Answered>;
  readonly #secrets: PendingRequests<SecretAnswer>;
  #trigger: 'user' | 'schedule' = 'user';
  #startedAt = 0;
  #stepCount = 0;
  #agentRun: AgentRun | undefined;
  #stopReason: StopReason | undefined;
  /** 기록하지 못한 오류입니다. 있으면 실행은 실패입니다. */
  #internalError: unknown;
  #isFinished = false;
  /** 쓰고 있는 답변입니다. 완성되면 같은 ID로 저장합니다. */
  #answer: { id: string; text: string } | undefined;
  /** 바로 반영할 지시를 보내 하던 일을 끊고 있습니다. */
  #isCutting = false;
  /** 사용자가 이번 작업 동안 폴더 안의 편집을 허용했습니다. */
  #editsAllowed = false;
  /** 사용자가 이번 작업 동안 묶어 허용한 일입니다. 종류와 대상이 모두 같아야 합니다. 저장하지 않습니다. */
  readonly #grants = new Set<string>();
  #changes: RunChanges | undefined;
  #browser: BrowserSession | undefined;
  #connected: ConnectorSession | undefined;
  #cancelTimer = () => {};
  #remainingMs = RUN_TIMEOUT_MS;
  #timerStartedAt = 0;

  constructor(roomId: string, deps: ActiveRunDeps) {
    this.#roomId = roomId;
    this.#deps = deps;
    this.#approvals = new PendingRequests(deps.clock, APPROVAL_TIMEOUT_MS, (id, result) =>
      this.#resolved(id, result),
    );
    this.#questions = new PendingRequests(deps.clock, QUESTION_TIMEOUT_MS, (id, result) =>
      this.#resolved(id, result),
    );
    // 로그인 값은 도구에만 넘기고 기록에는 결과만 남깁니다.
    this.#secrets = new PendingRequests(deps.clock, SECRET_TIMEOUT_MS, (id, { outcome }) =>
      this.#resolved(id, { outcome }),
    );
    this.finished = this.#run();
  }

  /** 준비하는 동안 온 지시는 저장만 하면 시작할 때 함께 전달합니다. */
  get accepting(): boolean {
    return !this.#stopReason && !this.#isFinished && (this.#agentRun?.accepting ?? true);
  }

  /** 쓰고 있는 답변 전체입니다. 막 연결한 폰이 중간부터 보지 않게 합니다. */
  get answer(): Ephemeral | undefined {
    return this.#answer && this.#toDelta(this.#answer.id, 0, this.#answer.text);
  }

  /** 저장한 뒤에 부릅니다. */
  send(input: AgentInput, delivery: 'next' | 'now'): void {
    if (delivery === 'now') {
      this.#isCutting = true;
      // 끊긴 도구의 승인에 늦게 답해도 실행되지 않게 먼저 닫습니다.
      this.#approvals.cancelAll();
    }
    this.#agentRun?.send(input, delivery);
    // 카드에 답하는 대신 메시지를 보냈습니다. 닫지 않으면 메시지가 답을 기다리는 동안 전달되지 않습니다.
    this.#questions.cancelAll();
    this.#secrets.cancelAll();
  }

  /** 브라우저를 쓰고 있으면 지금 화면입니다. */
  async captureBrowser(): Promise<Uint8Array | undefined> {
    return this.#isFinished ? undefined : this.#browser?.capture();
  }

  respondToApproval(requestId: string, answer: ApprovalAnswer): boolean {
    return this.#approvals.settle(requestId, answer);
  }

  respondToQuestions(requestId: string, answers: QuestionAnswers): boolean {
    return this.#questions.settle(requestId, { outcome: 'answered', answers });
  }

  respondToSecrets(requestId: string, answer: SecretAnswer): boolean {
    return this.#secrets.settle(requestId, answer);
  }

  /** 끝날 때까지 기다리려면 `finished`를 씁니다. */
  stop(reason: StopReason): void {
    if (this.#stopReason || this.#isFinished) return;
    this.#stopReason = reason;
    this.#cancelTimer();
    this.#cancelRequests();
    this.#agentRun?.interrupt();
    const graceMs = reason === 'shutdown' ? SHUTDOWN_GRACE_MS : INTERRUPT_GRACE_MS;
    this.#cancelTimer = this.#deps.clock.schedule(graceMs, () => this.#agentRun?.kill());
  }

  async #run(): Promise<RunStatus> {
    const { clock } = this.#deps;
    this.#startedAt = clock.now();
    let result: AgentRunResult;
    try {
      const { pendingInputs = [] } = this.#deps.rooms.get(this.#roomId) ?? {};
      if (pendingInputs.at(-1)?.scheduled) this.#trigger = 'schedule';
      this.#append({ type: 'run.started', trigger: this.#trigger }, { status: 'running' });
      result = await this.#execute();
    } catch (error) {
      result = { status: 'failed', error: this.#toAppError(error) };
    }
    this.#isFinished = true;
    this.#cancelTimer();
    await this.#browser?.close().catch(this.#deps.onError);
    await this.#connected?.close().catch(this.#deps.onError);
    await this.#recordChanges();
    const { status, error } = this.#outcome(result);
    try {
      this.#cancelRequests();
      this.#saveCutAnswer();
      this.#append(
        {
          type: 'run.finished',
          status,
          durationMs: Math.max(0, Math.round(clock.now() - this.#startedAt)),
          stepCount: this.#stepCount,
          ...(error && { error }),
        },
        {
          status,
          ...(result.status === 'failed' && result.sessionLost && { sessionId: null }),
        },
      );
    } catch (failure) {
      // 저장소를 쓸 수 없습니다. 앱을 다시 켤 때 중단된 작업으로 정리합니다.
      this.#deps.onError(failure);
    }
    return status;
  }

  async #execute(): Promise<AgentRunResult> {
    const { rooms, runner, tools, roomTools, blobs, findFolder, myInfo } = this.#deps;
    const room = rooms.get(this.#roomId);
    if (!room) throw new Error('room is missing');
    const folder = await findFolder(room);
    const usableInfo = myInfo ? await myInfo.usable() : {};
    const myInfoItems = MY_INFO_ITEMS.filter((item) => usableInfo[item] !== undefined);
    // 방에서 켠 연동만 불러옵니다. 나머지는 에이전트에 보이지 않습니다.
    const { connectors } = this.#deps;
    if (connectors && room.connectorIds.length > 0) {
      this.#connected = await connectors.open(room.connectorIds);
    }
    if (this.#stopReason) return { status: 'interrupted' };
    const inputs = await this.#loadInputs();
    if (this.#stopReason) return { status: 'interrupted' };
    this.#changes = this.#deps.changes.open(this.id, folder);
    this.#browser = this.#deps.browser?.open({
      folder,
      requestSecrets: (request) => this.#requestSecrets(request),
      askQuestions: (request) => this.#askQuestions(request),
      ...(myInfo && {
        myInfo: {
          usable: () => myInfo.usable(),
          registered: () => myInfo.registered(),
          isAllowedSite: (site) => myInfo.isAllowedSite(site),
          used: (items, site) => this.#recordMyInfoUse(items, site),
        },
      }),
      showImage: async (jpeg, alt) => {
        const blobId = await blobs.addImage(jpeg);
        this.#show({ type: 'image.captured', blobId, alt });
      },
      showFile: async (from, path) => {
        this.#showCard({ kind: 'files', files: [await blobs.addFile(from, path)] });
      },
    });
    this.#agentRun = runner.start({
      inputs,
      folder,
      ...(room.sessionId !== undefined && { sessionId: room.sessionId }),
      ...(room.model !== undefined && { model: room.model }),
      tools: [
        ...tools,
        ...(roomTools?.(room) ?? []),
        ...(this.#connected?.tools ?? []),
        ...(this.#browser?.tools ?? []),
        ...(myInfo
          ? [
              createGetMyInfoTool({
                read: async (item) => (await myInfo.usable())[item],
                used: (items) => this.#recordMyInfoUse(items),
              }),
            ]
          : []),
        createPresentTool({
          show: (card) => this.#showCard(card),
          addFile: (path) => blobs.addFile(folder, path),
        }),
      ],
      myInfoItems,
      ...(this.#connected && { connectors: this.#connected }),
      permissionMode: room.permissionMode,
      needsTitle: room.titleSource === 'default',
      trigger: this.#trigger,
      onEvent: (event) => this.#guard(() => this.#record(event)),
      authorize: (request) => this.#authorize(request),
      changes: this.#changes,
      askQuestions: (request) => this.#askQuestions(request),
    });
    this.#resumeTimer();
    return this.#agentRun.finished;
  }

  /** 준비하는 동안 더 온 지시까지 함께 전달합니다. */
  async #loadInputs(): Promise<AgentInput[]> {
    const { rooms, attachments } = this.#deps;
    const inputs: AgentInput[] = [];
    for (;;) {
      const next = rooms.get(this.#roomId)?.pendingInputs[inputs.length];
      if (!next) return inputs;
      inputs.push(await attachments.load(next));
    }
  }

  #outcome(result: AgentRunResult): { status: RunStatus; error?: AppError } {
    if (this.#internalError !== undefined) {
      return { status: 'failed', error: this.#toAppError(this.#internalError) };
    }
    // 멈추기 직전에 끝난 작업은 끝난 것입니다.
    if (result.status === 'done') return { status: 'done' };
    switch (this.#stopReason) {
      case 'user':
        return { status: 'interrupted' };
      case 'shutdown':
        return { status: 'interrupted', error: shutdownError() };
      case 'timeout':
        return {
          status: 'failed',
          error: createAppError('RUN_TIMEOUT', t('rooms.task-took-too-long')),
        };
      case undefined:
        return result;
    }
  }

  #record(event: AgentEvent): void {
    // 끝났다고 기록한 뒤에 온 이벤트는 순서가 맞지 않으므로 버립니다.
    if (this.#isFinished) return;
    const { rooms } = this.#deps;
    switch (event.type) {
      case 'session':
        rooms.update(this.#roomId, { sessionId: event.sessionId });
        return;
      case 'input.received': {
        // 끊긴 답변은 새 지시보다 앞에 남습니다.
        if (this.#isCutting) this.#saveCutAnswer();
        this.#isCutting = false;
        const pending = rooms.get(this.#roomId)?.pendingInputs ?? [];
        this.#append(
          { type: 'message.received', messageId: event.inputId },
          { pendingInputs: pending.filter((input) => input.id !== event.inputId) },
        );
        return;
      }
      case 'text.started':
        this.#saveCutAnswer();
        return;
      case 'text.delta': {
        this.#answer ??= { id: randomUUID(), text: '' };
        const { id, text } = this.#answer;
        this.#answer.text += event.text;
        this.#deps.onEphemeral(this.#toDelta(id, text.length, event.text));
        return;
      }
      case 'message': {
        const id = this.#answer?.id ?? randomUUID();
        this.#answer = undefined;
        const { markdown, checkpoint } = event;
        this.#append({
          type: 'message.assistant',
          id,
          markdown,
          ...(checkpoint !== undefined && { checkpoint }),
        });
        return;
      }
      case 'step.started':
        this.#stepCount++;
        this.#append(event);
        return;
      case 'step.finished':
        this.#append(event);
        return;
      case 'plan':
        this.#append({ type: 'plan.updated', items: event.items });
        return;
      case 'context':
        rooms.update(this.#roomId, { contextPercent: event.percent });
        return;
      case 'title':
        // 작업하는 동안 사용자가 이름을 바꿨을 수 있습니다.
        if (rooms.get(this.#roomId)?.titleSource !== 'default') return;
        this.#append(
          { type: 'room.renamed', title: event.title, source: 'auto' },
          { title: event.title, titleSource: 'auto' },
        );
    }
  }

  /** 중단하거나 지시를 바로 반영해 끊긴 답변도, 이미 보여 준 글이므로 사라지지 않게 남깁니다. */
  #saveCutAnswer(): void {
    const answer = this.#answer;
    this.#answer = undefined;
    if (!answer || answer.text.trim() === '') return;
    this.#append({ type: 'message.assistant', id: answer.id, markdown: answer.text });
  }

  #toDelta(messageId: string, offset: number, text: string): Ephemeral {
    return { kind: 'text.delta', roomId: this.#roomId, runId: this.id, messageId, offset, text };
  }

  #showCard(card: Card): void {
    this.#show({ type: 'card.presented', card: presentCard(card) });
  }

  #show(event: WithoutRunId<EventDraft>): void {
    if (!this.#isFinished) this.#guard(() => this.#append(event));
  }

  /** 과정과 사용 기록에 항목과 사이트만 남깁니다. */
  async #recordMyInfoUse(items: MyInfoItem[], site?: string): Promise<void> {
    if (this.#isFinished) return;
    const stepId = randomUUID();
    const kind = site === undefined ? 'other' : 'browser';
    const names = items.map((item) => myInfoLabels[item]).join(', ');
    const used = t('rooms.used-your-info-names', { names });
    const label = site === undefined ? used : `${used} (${site})`;
    this.#guard(() => {
      this.#record({ type: 'step.started', stepId, kind, label });
      this.#record({ type: 'step.finished', stepId, status: 'done' });
    });
    await this.#deps.myInfo?.recordUse({ items, ...(site !== undefined && { site }) });
  }

  /** 모든 도구 호출이 지나는 곳입니다. 규칙은 `decideApproval`에만 둡니다. */
  async #authorize({
    title,
    preview: createPreview,
    signal,
    outgoing,
    site,
    grantTarget,
    ...action
  }: ToolRequest): Promise<Authorization> {
    const isStopped = () => this.#stopReason !== undefined || this.#isFinished || signal.aborted;
    if (isStopped()) return { outcome: 'cancelled' };
    // 작업 중에 권한을 바꾸면 다음 호출부터 바로 적용합니다. 방이 없으면 아무것도 허용하지 않습니다.
    const mode = this.#deps.rooms.get(this.#roomId)?.permissionMode ?? 'read_only';
    const { myInfo } = this.#deps;
    const leaking = outgoing === undefined ? [] : ((await myInfo?.findIn(outgoing)) ?? []);
    if (isStopped()) return { outcome: 'cancelled' };
    const hasLeak = leaking.length > 0;
    const grantKey = grantTarget && JSON.stringify([action.risk, grantTarget.id]);
    const isGranted = grantKey !== undefined && this.#grants.has(grantKey);
    const context: ApprovalContext = {
      mode,
      editsAllowed: this.#editsAllowed,
      ...(grantKey !== undefined && { grant: isGranted ? 'given' : 'available' }),
    };
    const usual = decideApproval(action, context);
    // 묻지 않던 일도 내 정보가 들어 있으면 묻습니다.
    const isRaised = hasLeak && usual.decision === 'allow';
    const risk = isRaised ? 'personal' : action.risk;
    const decision = isRaised ? decideApproval({ ...action, risk }, context) : usual;
    if (decision.decision === 'deny') return { outcome: decision.reason };
    if (decision.decision === 'allow') return { outcome: 'allowed', by: decision.by };
    // 내 정보가 들어 있으면 더 넓게 허용해도 다음에 또 물으므로 제안하지 않습니다.
    const widen = hasLeak ? undefined : decision.widen;
    const { facts, ...rest } = await createPreview();
    const preview = {
      ...rest,
      facts: [...describeLeak(leaking, isRaised ? title : undefined), ...facts],
    };
    const answer = await this.#ask(this.#approvals, signal, (requestId, expiresAt) => ({
      type: 'approval.requested',
      requestId,
      // `none`은 묻지 않으므로 여기에 오지 않습니다. 와도 가장 조심스럽게 보여 줍니다.
      risk: risk === 'none' ? 'unknown' : risk,
      title: isRaised ? t('rooms.this-includes-your-info-continue') : title,
      preview,
      ...(widen === 'edits' && { canAllowEdits: true }),
      ...(widen === 'similar' && grantTarget && { grant: { label: grantTarget.label } }),
      ...(widen === 'auto' && { canSwitchToAuto: true }),
      ...(site !== undefined && { canAllowSite: true }),
      expiresAt,
    }));
    if (answer.outcome !== 'allowed') return answer;
    // 허용하는 순간에 중단됐을 수 있습니다.
    if (isStopped()) return { outcome: 'cancelled' };
    if (answer.allowedEdits) this.#editsAllowed = true;
    if (answer.allowedSimilar && grantKey !== undefined) this.#grants.add(grantKey);
    if (answer.allowedSite && site !== undefined) await myInfo?.allowSite(site);
    return { outcome: 'allowed', by: 'user' };
  }

  /** 실패하거나 중단한 작업도 이미 바꾼 파일은 되돌릴 수 있게 남깁니다. */
  async #recordChanges(): Promise<void> {
    try {
      const files = (await this.#changes?.summarize()) ?? [];
      if (files.length > 0) this.#append({ type: 'files.changed', files });
    } catch (error) {
      this.#deps.onError(error);
    }
  }

  #askQuestions({ questions, signal }: QuestionRequest): Promise<QuestionOutcome> {
    return this.#ask(this.#questions, signal, (requestId, expiresAt) => ({
      type: 'question.requested',
      requestId,
      questions,
      expiresAt,
    }));
  }

  #requestSecrets({ host, reason, fields, signal }: SecretRequest): Promise<SecretOutcome> {
    return this.#ask(this.#secrets, signal, (requestId, expiresAt) => ({
      type: 'secret.requested',
      requestId,
      host,
      reason,
      fields,
      expiresAt,
    }));
  }

  /** 요청을 기록하고 답이 올 때까지 실행을 멈춰 둡니다. */
  async #ask<T>(
    requests: PendingRequests<T>,
    signal: AbortSignal,
    toEvent: (requestId: string, expiresAt: number) => WithoutRunId<EventDraft>,
  ): Promise<T | Unanswered> {
    if (this.#stopReason || this.#isFinished || signal.aborted) return { outcome: 'cancelled' };
    if (!this.#isWaiting) this.#pauseTimer();
    const { requestId, expiresAt, result } = requests.open();
    const saved = this.#guard(() =>
      this.#append(toEvent(requestId, expiresAt), { status: 'waiting' }),
    );
    if (!saved) return { outcome: 'cancelled' };
    const cancel = () => requests.settle(requestId, { outcome: 'cancelled' });
    signal.addEventListener('abort', cancel, { once: true });
    return result.finally(() => signal.removeEventListener('abort', cancel));
  }

  get #isWaiting(): boolean {
    return this.#approvals.size + this.#questions.size + this.#secrets.size > 0;
  }

  /** 답을 저장했으면 `true`입니다. */
  #resolved(
    requestId: string,
    result: ApprovalAnswer | Answered | Unanswered | { outcome: 'submitted' },
  ): boolean {
    const isWaiting = this.#isWaiting;
    if (!isWaiting && !this.#stopReason) this.#resumeTimer();
    return this.#guard(() =>
      this.#append(
        { type: 'request.resolved', requestId, ...result },
        { status: isWaiting ? 'waiting' : 'running' },
      ),
    );
  }

  #cancelRequests(): void {
    this.#approvals.cancelAll();
    this.#questions.cancelAll();
    this.#secrets.cancelAll();
  }

  #resumeTimer(): void {
    this.#cancelTimer();
    this.#timerStartedAt = this.#deps.clock.now();
    this.#cancelTimer = this.#deps.clock.schedule(this.#remainingMs, () => this.stop('timeout'));
  }

  #pauseTimer(): void {
    this.#cancelTimer();
    this.#remainingMs -= this.#deps.clock.now() - this.#timerStartedAt;
  }

  /** 기록할 수 없는 작업은 계속하지 않습니다. */
  #guard(run: () => void): boolean {
    try {
      run();
      return true;
    } catch (error) {
      this.#internalError ??= error;
      this.#agentRun?.kill();
      return false;
    }
  }

  #append(event: WithoutRunId<EventDraft>, changes?: RoomChanges): void {
    this.#deps.log.append(this.#roomId, { ...event, runId: this.id }, changes);
  }

  #toAppError(error: unknown): AppError {
    if (error instanceof AppErrorException) return error.appError;
    this.#deps.onError(error);
    return createAppError('INTERNAL', t('rooms.something-went-wrong-during-task'));
  }
}

/** 승인 카드의 맨 위에 어떤 항목이 나가는지 적습니다. */
const describeLeak = (items: readonly MyInfoItem[], action?: string): Fact[] =>
  items.length === 0
    ? []
    : [
        {
          label: t('rooms.your-info-included'),
          value: items.map((item) => myInfoLabels[item]).join(', '),
          emphasis: true,
        },
        ...(action === undefined ? [] : [{ label: t('rooms.action'), value: action }]),
      ];
