import { randomUUID } from 'node:crypto';
import { plural, tr } from '@tethercat/i18n';
import {
  type AppError,
  AppErrorException,
  countRuns,
  createAppError,
  describeMoment,
  FORECAST_DAYS,
  MAX_SCHEDULES,
  nextOccurrence,
  occurrencesBetween,
  type RoomEvent,
  type ScheduleInput,
  type ScheduleRun,
  type ScheduleSummary,
} from '@tethercat/protocol';
import type { Clock } from '../ports/clock.js';
import type {
  RoomStore,
  Schedule,
  ScheduleStore,
  StoredScheduleRun,
  WorkspaceStore,
} from '../ports/store.js';
import type { RoomService } from '../rooms/room-service.js';

/** 앱을 켜거나 절전에서 깨어나는 데 걸리는 시간입니다. 이만큼은 늦어도 제때 실행한 것으로 봅니다. */
export const ON_TIME_MS = 5 * 60_000;
/** 연달아 이만큼 실패하면 멈춥니다. */
export const MAX_FAILURES = 3;
/** 모든 예약을 더해 하루에 실행할 수 있는 횟수입니다. */
export const MAX_RUNS_PER_DAY = 10;
/** 절전에서 깨어나거나 PC의 시계가 바뀌면 오래 걸어 둔 타이머가 맞지 않으므로 자주 다시 봅니다. */
const MAX_WAIT_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

export interface ScheduleServiceOptions {
  schedules: ScheduleStore;
  workspaces: Pick<WorkspaceStore, 'list'>;
  roomStore: Pick<RoomStore, 'get'>;
  /** 예약도 일반 작업과 같은 곳에서 실행합니다. 승인과 동시 실행 규칙을 따로 두지 않습니다. */
  rooms: Pick<RoomService, 'create' | 'update' | 'send' | 'isBusy' | 'recordFailure'>;
  clock: Clock;
  onChange: () => void;
  onError: (error: unknown) => void;
}

/** 저장하기 전에 사용자에게 보여 줄 내용입니다. */
export interface ScheduleForecast {
  nextRunAt: number;
  /** 앞으로 30일 동안 실행할 횟수입니다. */
  runs: number;
}

/**
 * 예약을 저장하고 정해진 시각에 실행합니다. 회차를 먼저 기록한 뒤에 실행하므로 도중에 꺼져도 같은
 * 회차를 두 번 실행하지 않습니다.
 */
export class ScheduleService {
  readonly #options: ScheduleServiceOptions;
  readonly #schedules: ScheduleStore;
  #cancelTimer: (() => void) | undefined;
  #isRunning = false;

  constructor(options: ScheduleServiceOptions) {
    this.#options = options;
    this.#schedules = options.schedules;
  }

  /** 방을 정리한 뒤(`RoomService.recover`)에 부릅니다. 꺼져 있던 동안의 회차도 여기서 처리합니다. */
  start(): void {
    for (const run of this.#schedules.openRuns()) {
      // 새 작업을 멈춘 동안 보관한 지시는 켠 뒤에도 순서를 기다립니다.
      if (run.roomId !== undefined && this.#options.rooms.isBusy(run.roomId)) continue;
      this.#schedules.updateRun(run.id, {
        status: 'interrupted',
        message: tr('PC 앱이 꺼져 중단됐습니다.', 'Stopped because the PC app was closed.'),
      });
    }
    this.#isRunning = true;
    this.wake();
  }

  stop(): void {
    this.#isRunning = false;
    this.#cancelTimer?.();
  }

  /** 때가 된 예약을 실행합니다. PC가 절전에서 깨어났을 때도 부릅니다. */
  wake(): void {
    if (!this.#isRunning) return;
    const now = this.#options.clock.now();
    for (const { id } of this.#schedules.list()) {
      try {
        this.#runDue(id, now);
      } catch (error) {
        // 예약 하나의 문제로 나머지를 멈추지 않습니다.
        this.#options.onError(error);
      }
    }
    this.#arm();
  }

  list(): ScheduleSummary[] {
    return this.#schedules.list().map((saved) => {
      const { failures: _, createdAt: __, ...schedule } = saved;
      const [lastRun] = this.#schedules.runs(schedule.id, 1);
      return { ...schedule, ...(lastRun && { lastRun: toRun(lastRun) }) };
    });
  }

  history(scheduleId: string, limit: number): ScheduleRun[] {
    this.#require(scheduleId);
    return this.#schedules.runs(scheduleId, limit).map(toRun);
  }

  /** 앞으로 실행할 예약이 있습니다. */
  hasUpcoming(): boolean {
    return this.#schedules.list().some(({ nextRunAt }) => nextRunAt !== undefined);
  }

  /** 저장할 수 있는지 확인하고 언제 몇 번 실행하는지 알려 줍니다. 저장하지는 않습니다. */
  forecast(input: ScheduleInput): ScheduleForecast {
    const { timing, timeZone, workspaceId } = input;
    const now = this.#options.clock.now();
    if (workspaceId !== undefined && !this.#hasWorkspace(workspaceId)) throw missingFolder();
    const nextRunAt = nextOccurrence(timing, timeZone, now);
    if (nextRunAt === undefined) {
      throw failure(
        'INVALID_INPUT',
        tr(
          `이미 지난 시각입니다. 지금은 ${describeMoment(now, timeZone)}입니다.`,
          `That time has already passed. It’s now ${describeMoment(now, timeZone)}.`,
        ),
      );
    }
    const others = this.#schedules.list().filter(({ id }) => id !== input.id);
    if (others.length >= MAX_SCHEDULES) {
      throw failure(
        'INVALID_INPUT',
        tr(
          `예약은 ${String(MAX_SCHEDULES)}개까지 만들 수 있습니다.`,
          `You can create up to ${String(MAX_SCHEDULES)} schedules.`,
        ),
      );
    }
    this.#checkFrequency([...others.filter(({ enabled }) => enabled), input], now);
    return { nextRunAt, runs: countRuns(timing, timeZone, now) };
  }

  /** 새 예약은 켜고, 있던 예약은 켜거나 끈 상태를 그대로 둡니다. */
  save(input: ScheduleInput): void {
    const { nextRunAt } = this.forecast(input);
    const saved = this.#schedules.get(input.id);
    const enabled = saved?.enabled ?? true;
    this.#schedules.save({
      ...input,
      enabled,
      ...(enabled && { nextRunAt }),
      failures: 0,
      stopped: saved?.stopped ?? false,
      ...(saved?.roomId !== undefined && { roomId: saved.roomId }),
      createdAt: saved?.createdAt ?? this.#options.clock.now(),
    });
    this.#changed();
  }

  setEnabled(scheduleId: string, enabled: boolean): void {
    const { nextRunAt: _, ...schedule } = this.#require(scheduleId);
    this.#schedules.save({
      ...schedule,
      enabled,
      ...(enabled && { nextRunAt: this.forecast(schedule).nextRunAt }),
      failures: 0,
      stopped: false,
    });
    this.#changed();
  }

  /** 하고 있는 실행은 멈추지 않습니다. 결과가 있는 방도 남습니다. */
  delete(scheduleId: string): void {
    this.#schedules.delete(scheduleId);
    this.#changed();
  }

  /** 지금 한 번 실행합니다. 다음 실행 시각은 그대로입니다. */
  async runNow(scheduleId: string): Promise<void> {
    const schedule = this.#require(scheduleId);
    if (this.#isBusy(schedule)) {
      throw failure(
        'INVALID_INPUT',
        tr(
          '이전 실행이 끝난 뒤에 다시 실행할 수 있습니다.',
          'You can run it again after the previous run finishes.',
        ),
      );
    }
    const run = newRun(schedule, this.#options.clock.now(), true);
    if (this.#schedules.claim(run, schedule.nextRunAt)) await this.#execute(schedule, run);
  }

  /** 이벤트를 저장한 뒤 부릅니다. */
  onEvent(event: RoomEvent): void {
    if (event.type !== 'run.finished') return;
    const run = this.#schedules.openRuns().find(({ roomId }) => roomId === event.roomId);
    if (run) this.#finish(run, event.status, event.error?.message);
  }

  #runDue(scheduleId: string, now: number): void {
    const schedule = this.#schedules.get(scheduleId);
    if (!schedule?.enabled || schedule.nextRunAt === undefined || schedule.nextRunAt > now) return;
    const { timing, timeZone, nextRunAt, missed } = schedule;
    const due = [nextRunAt, ...occurrencesBetween(timing, timeZone, nextRunAt, now)];
    const next = nextOccurrence(timing, timeZone, now);
    const last = due.at(-1) ?? nextRunAt;
    const runsLast = now - last <= ON_TIME_MS || missed === 'run_late';
    const skipped = runsLast ? due.slice(0, -1) : due;
    // 늦게라도 실행하는 예약은 밀린 회차를 마지막 한 번으로 모읍니다.
    if (missed === 'skip') this.#skip(schedule, skipped, runsLast ? last : next);
    if (!runsLast) return;
    const isBusy = this.#isBusy(schedule);
    const run = newRun(schedule, last, false);
    if (!this.#schedules.claim(run, next)) return;
    if (isBusy) {
      this.#schedules.updateRun(run.id, {
        status: 'skipped',
        message: tr(
          '이전 실행이 끝나지 않아 건너뛰었습니다.',
          'Skipped because the previous run hadn’t finished.',
        ),
      });
      this.#options.onChange();
      return;
    }
    this.#execute(schedule, run).catch(this.#options.onError);
  }

  /** 꺼져 있던 동안의 회차를 하나로 묶어 기록하고 폰에 알립니다. */
  #skip(schedule: Schedule, due: readonly number[], next: number | undefined): void {
    const last = due.at(-1);
    if (last === undefined) return;
    const when = describeMoment(last, schedule.timeZone);
    const message =
      due.length === 1
        ? tr(
            `PC가 꺼져 있어 ${when} 실행을 건너뛰었습니다.`,
            `Skipped the ${when} run because the PC was off.`,
          )
        : tr(
            `PC가 꺼져 있어 ${when}까지 ${String(due.length)}번을 건너뛰었습니다.`,
            `Skipped ${plural(due.length, 'run')} up to ${when} because the PC was off.`,
          );
    const run = { ...newRun(schedule, last, false), status: 'skipped', message } as const;
    if (this.#schedules.claim(run, next)) {
      this.#notify(schedule, createAppError('SCHEDULE_SKIPPED', message));
    }
  }

  async #execute(schedule: Schedule, run: StoredScheduleRun): Promise<void> {
    const { rooms } = this.#options;
    try {
      const { workspaceId, permissionMode, connectorIds, prompt } = schedule;
      if (workspaceId !== undefined && !this.#hasWorkspace(workspaceId)) throw missingFolder();
      const roomId = this.#ensureRoom(schedule);
      // 채팅에서 바꾼 권한이 아니라 예약을 저장할 때 확인한 권한으로 실행합니다.
      rooms.update(roomId, { permissionMode, connectorIds });
      this.#schedules.updateRun(run.id, { roomId });
      await rooms.send({
        roomId,
        text: prompt,
        clientMessageId: run.id,
        delivery: 'next',
        scheduled: true,
      });
      this.#options.onChange();
    } catch (error) {
      const appError =
        error instanceof AppErrorException
          ? error.appError
          : createAppError(
              'INTERNAL',
              tr('예약한 작업을 시작하지 못했습니다.', 'Couldn’t start the scheduled task.'),
            );
      if (!(error instanceof AppErrorException)) this.#options.onError(error);
      // 먼저 닫아야 아래에서 남기는 기록을 이 실행의 결과로 다시 세지 않습니다.
      this.#schedules.updateRun(run.id, { status: 'failed' });
      this.#notify(schedule, appError);
      this.#finish(run, 'failed', appError.message);
    }
  }

  #finish(run: StoredScheduleRun, status: 'done' | 'failed' | 'interrupted', message?: string) {
    this.#schedules.updateRun(run.id, { status, ...(message !== undefined && { message }) });
    const schedule = this.#schedules.get(run.scheduleId);
    if (schedule && status === 'done') this.#schedules.save({ ...schedule, failures: 0 });
    // 직접 실행한 것은 사용자가 결과를 보고 있으므로 세지 않습니다.
    if (schedule && status === 'failed' && !run.manual) this.#countFailure(schedule);
    this.#options.onChange();
  }

  #countFailure({ nextRunAt, ...schedule }: Schedule): void {
    const failures = schedule.failures + 1;
    if (failures < MAX_FAILURES) {
      this.#schedules.save({
        ...schedule,
        failures,
        ...(nextRunAt !== undefined && { nextRunAt }),
      });
      return;
    }
    this.#schedules.save({ ...schedule, failures, enabled: false, stopped: true });
    const error = createAppError(
      'SCHEDULE_STOPPED',
      tr(
        `${String(MAX_FAILURES)}번 연달아 실패해 '${schedule.name}' 예약을 멈췄습니다.`,
        `Paused the schedule “${schedule.name}” after ${String(MAX_FAILURES)} failures in a row.`,
      ),
    );
    // 실패한 작업이 완전히 끝난 뒤에 남깁니다.
    this.#options.clock.schedule(0, () => {
      try {
        this.#notify(schedule, error);
      } catch (reason) {
        this.#options.onError(reason);
      }
    });
  }

  /** 예약의 방에 남겨, 알림을 누르면 이유를 볼 수 있게 합니다. */
  #notify(schedule: Schedule, error: AppError): void {
    const roomId = this.#ensureRoom(schedule);
    // 작업 중인 대화의 상태를 바꾸지 않습니다. 이유는 실행 기록에 있습니다.
    if (!this.#options.rooms.isBusy(roomId)) this.#options.rooms.recordFailure(roomId, error);
    this.#options.onChange();
  }

  /** 예약마다 방 하나에 결과를 모읍니다. 방을 지웠거나 폴더를 바꿨으면 새로 만듭니다. */
  #ensureRoom({ id, name, permissionMode, connectorIds, workspaceId }: Schedule): string {
    const { rooms, roomStore } = this.#options;
    const folder =
      workspaceId !== undefined && this.#hasWorkspace(workspaceId) ? workspaceId : undefined;
    const saved = this.#schedules.get(id);
    const room = saved?.roomId === undefined ? undefined : roomStore.get(saved.roomId);
    if (room && room.workspaceId === folder) return room.id;
    const { id: roomId } = rooms.create({
      permissionMode,
      connectorIds,
      ...(folder !== undefined && { workspaceId: folder }),
    });
    rooms.update(roomId, { title: name });
    if (saved) this.#schedules.save({ ...saved, roomId });
    return roomId;
  }

  #isBusy({ id, roomId }: Schedule): boolean {
    return (
      (roomId !== undefined && this.#options.rooms.isBusy(roomId)) ||
      this.#schedules.openRuns().some(({ scheduleId }) => scheduleId === id)
    );
  }

  #hasWorkspace(workspaceId: string): boolean {
    return this.#options.workspaces.list().some(({ id }) => id === workspaceId);
  }

  #checkFrequency(schedules: readonly ScheduleInput[], now: number): void {
    const until = now + FORECAST_DAYS * DAY_MS;
    const all = schedules
      .flatMap(({ timing, timeZone }) => occurrencesBetween(timing, timeZone, now, until))
      .toSorted((a, b) => a - b);
    const isTooOften = all.some((at, index) => {
      const later = all[index + MAX_RUNS_PER_DAY];
      return later !== undefined && later - at < DAY_MS;
    });
    if (isTooOften) {
      throw failure(
        'INVALID_INPUT',
        tr(
          `Claude 사용 한도를 아끼기 위해 모든 예약을 더해 하루 ${String(MAX_RUNS_PER_DAY)}번까지만 실행할 수 있습니다.`,
          `To save your Claude usage limit, all schedules together can run up to ${String(MAX_RUNS_PER_DAY)} times a day.`,
        ),
      );
    }
  }

  #arm(): void {
    this.#cancelTimer?.();
    const times = this.#schedules.list().flatMap(({ nextRunAt }) => nextRunAt ?? []);
    if (!this.#isRunning || times.length === 0) return;
    const wait = Math.max(0, Math.min(...times) - this.#options.clock.now());
    this.#cancelTimer = this.#options.clock.schedule(Math.min(wait, MAX_WAIT_MS), () =>
      this.wake(),
    );
  }

  #changed(): void {
    this.#arm();
    this.#options.onChange();
  }

  #require(scheduleId: string): Schedule {
    const schedule = this.#schedules.get(scheduleId);
    if (!schedule)
      throw failure('NOT_FOUND', tr('예약을 찾지 못했습니다.', 'Couldn’t find the schedule.'));
    return schedule;
  }
}

const newRun = (schedule: Schedule, dueAt: number, manual: boolean): StoredScheduleRun => ({
  id: randomUUID(),
  scheduleId: schedule.id,
  dueAt,
  status: 'running',
  manual,
});

const toRun = (stored: StoredScheduleRun): ScheduleRun => {
  const { scheduleId: _, ...run } = stored;
  return run;
};

const missingFolder = () =>
  failure(
    'NOT_FOUND',
    tr(
      '예약한 폴더를 찾지 못했습니다. PC에서 폴더를 확인해 주세요.',
      'Couldn’t find the scheduled folder. Check the folder on your PC.',
    ),
  );

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}
