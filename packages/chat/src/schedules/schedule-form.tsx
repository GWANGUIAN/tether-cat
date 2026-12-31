import { plural, tr } from '@tethercat/i18n';
import {
  countRuns,
  describeMoment,
  FORECAST_DAYS,
  MAX_PROMPT_LENGTH,
  MAX_SCHEDULE_NAME,
  nextOccurrence,
  type ScheduleInput,
  type ScheduleTiming,
  type Snapshot,
} from '@tethercat/protocol';
import { Banner, Button, RadioGroup, Select, Switch, TextArea, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { errorMessage } from '../errors.js';
import { permissionOptions } from '../rooms/permission-options.js';
import { deviceTimeZone } from '../time-zone.js';
import { ConnectorSwitches } from '../options/connector-switches.js';
import { FolderSelect } from '../options/folder-select.js';
import { type Repeat, type ScheduleDraft, toInput, toTiming } from './schedule-draft.js';
import { WeekdayPicker } from './weekday-picker.js';

const repeats = [
  { value: 'once', label: tr('한 번', 'Once') },
  { value: 'daily', label: tr('매일', 'Daily') },
  { value: 'weekdays', label: tr('평일', 'Weekdays') },
  { value: 'weekly', label: tr('매주', 'Weekly') },
  { value: 'monthly', label: tr('매월', 'Monthly') },
] as const satisfies readonly { value: Repeat; label: string }[];

const daysOfMonth = Array.from({ length: 31 }, (_, index) => ({
  value: String(index + 1),
  label: tr(`${String(index + 1)}일`, `Day ${String(index + 1)}`),
}));

export interface ScheduleFormProps {
  initial: ScheduleDraft;
  /** 이 화면을 연 시각입니다. */
  now: number;
  workspaces: Snapshot['workspaces'];
  connectors: Snapshot['connectors'];
  isOnline: boolean;
  /** 이 화면을 쓰는 기기입니다. 예: "이 폰" */
  deviceName: string;
  onSave: (schedule: ScheduleInput) => Promise<void>;
}

/** 저장하기 전에 다음 실행 시각과 한 달 동안의 실행 횟수를 보여 줍니다. */
export function ScheduleForm({
  initial,
  now,
  workspaces,
  connectors,
  isOnline,
  deviceName,
  onSave,
}: ScheduleFormProps) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const change = (changes: Partial<ScheduleDraft>) => {
    setError(undefined);
    setDraft((current) => ({ ...current, ...changes }));
  };
  const timing = toTiming(draft);
  const canSave = isOnline && timing && draft.name.trim() !== '' && draft.prompt.trim() !== '';

  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    if (!timing) return;
    setIsSaving(true);
    try {
      await onSave(toInput(draft, timing, connectors));
    } catch (reason) {
      setError(errorMessage(reason));
      setIsSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-5 pb-2" onSubmit={(event) => void save(event)}>
      <TextField
        label={tr('이름', 'Name')}
        placeholder={tr('아침 일정', 'Morning briefing')}
        value={draft.name}
        maxLength={MAX_SCHEDULE_NAME}
        onChange={(event) => change({ name: event.target.value })}
      />
      <TextArea
        label={tr('할 일', 'Request')}
        placeholder={tr('오늘 일정을 알려 줘', 'Tell me what’s on my calendar today')}
        value={draft.prompt}
        maxLength={MAX_PROMPT_LENGTH}
        onChange={(event) => change({ prompt: event.target.value })}
      />
      <Select
        label={tr('반복', 'Repeat')}
        options={repeats}
        value={draft.repeat}
        onValueChange={(value) => {
          const repeat = repeats.find((option) => option.value === value)?.value;
          if (repeat) change({ repeat });
        }}
      />
      {draft.repeat === 'once' && (
        <TextField
          label={tr('날짜', 'Date')}
          type="date"
          value={draft.date}
          onChange={(event) => change({ date: event.target.value })}
        />
      )}
      {draft.repeat === 'weekly' && (
        <WeekdayPicker days={draft.days} onChange={(days) => change({ days })} />
      )}
      {draft.repeat === 'monthly' && (
        <Select
          label={tr('날짜', 'Date')}
          options={daysOfMonth}
          value={String(draft.dayOfMonth)}
          onValueChange={(value) => change({ dayOfMonth: Number(value) })}
          {...(draft.dayOfMonth > 28 && {
            hint: tr(
              '이 날짜가 없는 달에는 마지막 날에 실행해요.',
              'In months without this day, it runs on the last day.',
            ),
          })}
        />
      )}
      <TextField
        label={tr('시각', 'Time')}
        type="time"
        value={draft.time}
        onChange={(event) => change({ time: event.target.value })}
      />
      <TimeZoneSelect
        value={draft.timeZone}
        deviceName={deviceName}
        onChange={(timeZone) => change({ timeZone })}
      />
      <FolderSelect
        workspaces={workspaces}
        value={draft.workspaceId}
        noneLabel={tr('폴더 없이', 'No folder')}
        onChange={(workspaceId) => change({ workspaceId })}
      />
      <RadioGroup
        label={tr('권한', 'Permission')}
        hint={tr(
          '보내기, 결제, 삭제, 게시는 어떤 권한이든 승인해야 실행해요.',
          'Sending, paying, deleting and posting always need your approval, whatever the permission.',
        )}
        options={permissionOptions}
        value={draft.permissionMode}
        onValueChange={(value) => {
          const mode = permissionOptions.find((option) => option.value === value)?.value;
          if (mode) change({ permissionMode: mode });
        }}
      />
      {connectors.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="px-1 text-label font-semibold">{tr('연동', 'Connectors')}</legend>
          <ConnectorSwitches
            connectors={connectors}
            selected={draft.connectorIds}
            onChange={(connectorIds) => change({ connectorIds })}
          />
        </fieldset>
      )}
      <Switch
        label={tr('늦게라도 실행', 'Run late')}
        description={tr(
          'PC가 꺼져 있어 놓쳤으면 켜졌을 때 한 번 실행해요. 끄면 건너뛰고 알려 줘요.',
          'If the PC was off at that time, it runs once when the PC is back on. When off, it’s skipped and you’re notified.',
        )}
        checked={draft.missed === 'run_late'}
        onCheckedChange={(checked) => change({ missed: checked ? 'run_late' : 'skip' })}
      />
      {timing && <Forecast timing={timing} timeZone={draft.timeZone} now={now} />}
      {error !== undefined && <Banner tone="danger" role="alert" title={error} />}
      <Button type="submit" block loading={isSaving} disabled={!canSave}>
        {tr('저장', 'Save')}
      </Button>
    </form>
  );
}

/** 여행 중에 만든 예약처럼 기기와 시간대가 다를 때만 고르게 합니다. */
function TimeZoneSelect({
  value,
  deviceName,
  onChange,
}: {
  value: string;
  deviceName: string;
  onChange: (timeZone: string) => void;
}) {
  const [zones] = useState(() => [...new Set([value, deviceTimeZone()])]);
  if (zones.length === 1) return null;
  return (
    <Select
      label={tr('시간대', 'Time zone')}
      hint={tr(
        `예약과 ${deviceName}의 시간대가 달라요.`,
        `The schedule and ${deviceName} are in different time zones.`,
      )}
      options={zones.map((zone) => ({
        value: zone,
        label: zone === deviceTimeZone() ? `${zone} (${deviceName})` : zone,
      }))}
      value={value}
      onValueChange={onChange}
    />
  );
}

function Forecast({
  timing,
  timeZone,
  now,
}: {
  timing: ScheduleTiming;
  timeZone: string;
  now: number;
}) {
  const next = nextOccurrence(timing, timeZone, now);
  if (next === undefined)
    return (
      <Banner tone="danger" title={tr('이미 지난 시각이에요', 'That time has already passed')} />
    );
  const runs = countRuns(timing, timeZone, now);
  return (
    <Banner
      tone="accent"
      title={tr(
        `다음 실행: ${describeMoment(next, timeZone)}`,
        `Next run: ${describeMoment(next, timeZone)}`,
      )}
    >
      {timing.kind === 'once'
        ? tr(
            '한 번 실행하고 끝나요. 실행할 때 Claude 사용 한도를 써요.',
            'Runs once and ends. The run counts toward your Claude usage limit.',
          )
        : tr(
            `앞으로 ${String(FORECAST_DAYS)}일 동안 ${String(runs)}번 실행해요. 실행할 때마다 Claude 사용 한도를 써요.`,
            `Runs ${plural(runs, 'time')} in the next ${String(FORECAST_DAYS)} days. Each run counts toward your Claude usage limit.`,
          )}
    </Banner>
  );
}
