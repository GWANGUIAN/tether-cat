import { randomUUID } from 'node:crypto';
import {
  type AppError,
  AppErrorException,
  createAppError,
  type Ephemeral,
  type RunStatus,
} from '@tethercat/protocol';
import type { AgentTool } from '../agent/agent-tool.js';
import type {
  AgentEvent,
  AgentInput,
  AgentRun,
  AgentRunner,
  AgentRunResult,
  ApprovalOutcome,
  ApprovalRequest,
} from '../ports/agent-runner.js';
import type { Clock } from '../ports/clock.js';
import type { Room, RoomChanges, RoomStore } from '../ports/store.js';
import { PendingApprovals } from './pending-approvals.js';
import type { EventDraft, RoomLog } from './room-log.js';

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
  findFolder: (room: Room) => Promise<string>;
  onEphemeral: (item: Ephemeral) => void;
  /** 예상하지 못한 오류입니다. 진단 로그에 남깁니다. */
  onError: (error: unknown) => void;
}

/** 종류마다 따로 뺍니다. */
type WithoutRunId<T> = T extends unknown ? Omit<T, 'runId'> : never;

type StopReason = 'user' | 'timeout' | 'shutdown';

/** 앱이 꺼져 끝난 작업입니다. 저절로 다시 실행하지 않고 사용자가 이어 가게 합니다. */
export const shutdownError = () =>
  createAppError('RUN_FAILED', 'PC 앱이 꺼져 작업이 중단됐습니다. 메시지를 보내면 이어서 합니다.');

/** 방 하나의 실행 하나입니다. 에이전트의 이벤트를 방의 기록으로 바꾸고, 시간과 중단을 관리합니다. */
export class ActiveRun {
  readonly id = randomUUID();
  /** 기록까지 끝난 뒤에 끝납니다. 던지지 않습니다. */
  readonly finished: Promise<RunStatus>;
  readonly #roomId: string;
  readonly #deps: ActiveRunDeps;
  readonly #approvals: PendingApprovals;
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
  #cancelTimer = () => {};
  #remainingMs = RUN_TIMEOUT_MS;
  #timerStartedAt = 0;

  constructor(roomId: string, deps: ActiveRunDeps) {
    this.#roomId = roomId;
    this.#deps = deps;
    this.#approvals = new PendingApprovals(deps.clock, (requestId, outcome) => {
      const isWaiting = this.#approvals.size > 0;
      if (!isWaiting && !this.#stopReason) this.#resumeTimer();
      return this.#guard(() =>
        this.#append(
          { type: 'request.resolved', requestId, outcome },
          { status: isWaiting ? 'waiting' : 'running' },
        ),
      );
    });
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
    if (delivery === 'now') this.#isCutting = true;
    this.#agentRun?.send(input, delivery);
  }

  respond(requestId: string, outcome: 'allowed' | 'denied'): boolean {
    return this.#approvals.settle(requestId, outcome);
  }

  /** 끝날 때까지 기다리려면 `finished`를 씁니다. */
  stop(reason: StopReason): void {
    if (this.#stopReason || this.#isFinished) return;
    this.#stopReason = reason;
    this.#cancelTimer();
    this.#approvals.cancelAll();
    this.#agentRun?.interrupt();
    const graceMs = reason === 'shutdown' ? SHUTDOWN_GRACE_MS : INTERRUPT_GRACE_MS;
    this.#cancelTimer = this.#deps.clock.schedule(graceMs, () => this.#agentRun?.kill());
  }

  async #run(): Promise<RunStatus> {
    const { clock } = this.#deps;
    this.#startedAt = clock.now();
    let result: AgentRunResult;
    try {
      this.#append({ type: 'run.started', trigger: 'user' }, { status: 'running' });
      result = await this.#execute();
    } catch (error) {
      result = { status: 'failed', error: this.#toAppError(error) };
    }
    this.#isFinished = true;
    this.#cancelTimer();
    const { status, error } = this.#outcome(result);
    try {
      this.#approvals.cancelAll();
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
    const { rooms, runner, tools, findFolder } = this.#deps;
    const room = rooms.get(this.#roomId);
    if (!room) throw new Error('room is missing');
    const folder = await findFolder(room);
    if (this.#stopReason) return { status: 'interrupted' };
    // 폴더를 찾는 동안 더 온 지시까지 함께 전달합니다.
    const inputs = rooms.get(this.#roomId)?.pendingInputs ?? [];
    this.#agentRun = runner.start({
      inputs,
      folder,
      ...(room.sessionId !== undefined && { sessionId: room.sessionId }),
      ...(room.model !== undefined && { model: room.model }),
      tools,
      needsTitle: room.titleSource === 'default',
      onEvent: (event) => this.#guard(() => this.#record(event)),
      requestApproval: (request) => this.#requestApproval(request),
    });
    this.#resumeTimer();
    return this.#agentRun.finished;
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
          error: createAppError('RUN_TIMEOUT', '작업이 너무 오래 걸려 멈췄습니다.'),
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
        this.#append({ type: 'message.assistant', id, markdown: event.markdown });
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

  async #requestApproval({
    risk,
    title,
    preview,
    signal,
  }: ApprovalRequest): Promise<ApprovalOutcome> {
    if (this.#stopReason || this.#isFinished || signal.aborted) return 'cancelled';
    const { requestId, expiresAt, outcome } = this.#approvals.open();
    this.#pauseTimer();
    const saved = this.#guard(() =>
      this.#append(
        { type: 'approval.requested', requestId, risk, title, preview, expiresAt },
        { status: 'waiting' },
      ),
    );
    if (!saved) return 'cancelled';
    const cancel = () => this.#approvals.settle(requestId, 'cancelled');
    signal.addEventListener('abort', cancel, { once: true });
    return outcome.finally(() => signal.removeEventListener('abort', cancel));
  }

  #resumeTimer(): void {
    this.#cancelTimer();
    this.#timerStartedAt = this.#deps.clock.now();
    this.#cancelTimer = this.#deps.clock.schedule(this.#remainingMs, () => this.stop('timeout'));
  }

  #pauseTimer(): void {
    // 이미 다른 응답을 기다리고 있으면 멈춰 있습니다.
    if (this.#approvals.size > 1) return;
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
    return createAppError('INTERNAL', '작업 중에 문제가 생겼습니다. 진단 로그를 확인해 주세요.');
  }
}
