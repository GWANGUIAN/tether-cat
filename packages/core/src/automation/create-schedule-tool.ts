import { randomUUID } from 'node:crypto';
import {
  AppErrorException,
  describeMoment,
  describeTiming,
  type Fact,
  FORECAST_DAYS,
  localDateAndMinute,
  MAX_PROMPT_LENGTH,
  MAX_SCHEDULE_NAME,
  type PermissionMode,
  type ScheduleInput,
  type ScheduleTiming,
} from '@tethercat/protocol';
import { z } from 'zod';
import { type AgentTool, type AgentToolResult, defineAgentTool } from '../agent/agent-tool.js';
import { visibleText } from '../approvals/visible-text.js';
import type { Clock } from '../ports/clock.js';
import type { Room } from '../ports/store.js';
import type { ScheduleService } from './schedule-service.js';
import { t } from '../messages/index.js';

const dayNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

const inputSchema = z.object({
  name: z.string().trim().min(1).max(MAX_SCHEDULE_NAME).describe('짧은 이름. 예: 아침 일정'),
  instruction: z
    .string()
    .trim()
    .min(1)
    .max(MAX_PROMPT_LENGTH)
    .describe('실행할 때마다 새 대화에 보낼 지시. 이 대화를 몰라도 이해할 수 있게 씁니다.'),
  repeat: z.enum(['once', 'daily', 'weekdays', 'weekly', 'monthly']),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional()
    .describe('24시간제 HH:MM'),
  date: z.iso.date().optional().describe('once일 때의 날짜. YYYY-MM-DD'),
  in_minutes: z
    .int()
    .min(1)
    .max(1440)
    .optional()
    .describe('once를 "30분 뒤"처럼 부탁받았을 때. date와 time 대신 씁니다.'),
  days: z.array(z.enum(dayNames)).min(1).max(7).optional().describe('weekly일 때의 요일'),
  day_of_month: z.int().min(1).max(31).optional().describe('monthly일 때의 날짜'),
  run_late: z
    .boolean()
    .optional()
    .describe('PC가 꺼져 있었으면 켜진 뒤에라도 실행합니다. 사용자가 원할 때만 true로 둡니다.'),
});
type Input = z.output<typeof inputSchema>;

export interface CreateScheduleToolOptions {
  room: Pick<Room, 'workspaceId' | 'connectorIds' | 'permissionMode'>;
  schedules: Pick<ScheduleService, 'forecast' | 'save'>;
  clock: Clock;
  timeZone: string;
  folderName: string | undefined;
  connectorName: (id: string) => string;
}

/** 폰의 권한 이름과 같게 씁니다. */
const permissionNames: Record<PermissionMode, string> = {
  read_only: t('automation.read-only'),
  ask: t('automation.ask-first'),
  auto_edit: t('automation.auto-accept-edits'),
  auto: t('automation.auto'),
};

/** 채팅에서 예약을 만듭니다. 위험도가 `schedule`이라 어떤 권한에서도 사용자가 승인해야 저장합니다. */
export function createScheduleTool(options: CreateScheduleToolOptions): AgentTool {
  const { room, schedules, clock, timeZone, folderName, connectorName } = options;
  const today = localDateAndMinute(clock.now(), timeZone).date;

  const describe = (schedule: ScheduleInput): Fact[] => {
    const { nextRunAt, runs } = schedules.forecast(schedule);
    return [
      { label: t('automation.name'), value: visibleText(schedule.name) },
      { label: t('automation.when'), value: describeTiming(schedule.timing), emphasis: true },
      {
        label: t('automation.next-run'),
        value: `${describeMoment(nextRunAt, timeZone)} (${timeZone})`,
      },
      ...(schedule.timing.kind === 'once'
        ? []
        : [
            {
              label: t('automation.expected-runs'),
              value: t('automation.runs-in-days', { runs, days: FORECAST_DAYS }),
            },
          ]),
      { label: t('automation.folder'), value: visibleText(folderName ?? t('automation.none')) },
      {
        label: t('automation.connectors'),
        value: room.connectorIds.map(connectorName).join(', ') || t('automation.none'),
      },
      { label: t('automation.permission'), value: permissionNames[room.permissionMode] },
      {
        label: t('automation.if-pc-was-off'),
        value:
          schedule.missed === 'skip' ? t('automation.skip-and-notify') : t('automation.run-late'),
      },
    ];
  };

  return defineAgentTool({
    name: 'create_schedule',
    description: `정해진 시각에 저절로 실행할 작업을 예약합니다. 사용자가 "매일", "내일 아침에", "30분 뒤에"처럼 나중에 하라고 부탁했을 때만 씁니다. 오늘은 ${today}이고 시간대는 ${timeZone}입니다. 사용자가 내용을 보고 승인해야 저장됩니다. 가장 잦은 간격은 하루 한 번입니다. 저장한 예약을 고치거나 지우는 일은 할 수 없으니 휴대폰의 설정 > 예약에서 하라고 안내하세요.`,
    inputSchema,
    kind: 'other',
    staysLocal: true,
    label: ({ name }) => t('automation.preparing-schedule-name', { name }),
    inspect: async (input) => {
      let schedule: ScheduleInput;
      try {
        schedule = {
          id: randomUUID(),
          name: input.name,
          prompt: input.instruction,
          timing: toTiming(input, clock.now(), timeZone),
          timeZone,
          ...(room.workspaceId !== undefined && { workspaceId: room.workspaceId }),
          connectorIds: room.connectorIds,
          permissionMode: room.permissionMode,
          missed: input.run_late ? 'run_late' : 'skip',
        };
        schedules.forecast(schedule);
      } catch (error) {
        const result = toFailure(error);
        return {
          risk: 'none',
          title: t('automation.save-schedule'),
          preview: () => ({ facts: [] }),
          execute: async () => result,
        };
      }
      return {
        risk: 'schedule',
        title: t('automation.save-this-schedule'),
        preview: () => ({ facts: describe(schedule), body: visibleText(schedule.prompt) }),
        execute: async () => {
          try {
            // 승인을 기다리는 동안 시각이 지났거나 다른 예약이 늘었을 수 있어 저장할 때 다시 확인합니다.
            schedules.save(schedule);
          } catch (error) {
            return toFailure(error);
          }
          return { text: `예약했습니다. ${describeTiming(schedule.timing)} (${timeZone})` };
        },
      };
    },
  });
}

function toTiming(input: Input, now: number, timeZone: string): ScheduleTiming {
  const { repeat } = input;
  if (repeat === 'once' && input.in_minutes !== undefined) {
    // 분 단위로 예약하므로 말한 시간보다 이르지 않게 올립니다.
    const at = Math.ceil((now + input.in_minutes * 60_000) / 60_000) * 60_000;
    const { date, minute } = localDateAndMinute(at, timeZone);
    return { kind: 'once', date, time: minute };
  }
  if (input.time === undefined) throw new MissingInputError('time');
  const [hour = 0, minute = 0] = input.time.split(':').map(Number);
  const time = hour * 60 + minute;
  switch (repeat) {
    case 'once':
      if (input.date === undefined) throw new MissingInputError('date');
      return { kind: 'once', date: input.date, time };
    case 'daily':
    case 'weekdays':
      return { kind: repeat, time };
    case 'weekly':
      if (!input.days) throw new MissingInputError('days');
      return {
        kind: 'weekly',
        days: [...new Set(input.days.map((day) => dayNames.indexOf(day)))].toSorted(
          (a, b) => a - b,
        ),
        time,
      };
    case 'monthly':
      if (input.day_of_month === undefined) throw new MissingInputError('day_of_month');
      return { kind: 'monthly', day: input.day_of_month, time };
  }
}

class MissingInputError extends Error {
  override readonly name = 'MissingInputError';
}

function toFailure(error: unknown): AgentToolResult {
  if (error instanceof MissingInputError) {
    return { text: `${error.message} 값이 필요합니다.`, isError: true };
  }
  if (error instanceof AppErrorException) {
    return { text: `예약하지 못했습니다. ${error.appError.message}`, isError: true };
  }
  throw error;
}
