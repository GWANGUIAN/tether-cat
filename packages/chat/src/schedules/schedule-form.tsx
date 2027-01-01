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
import { permissionOptionsFor } from '../rooms/permission-options.js';
import { deviceTimeZone } from '../time-zone.js';
import { ConnectorSwitches } from '../options/connector-switches.js';
import { FolderSelect } from '../options/folder-select.js';
import { type Repeat, type ScheduleDraft, toInput, toTiming } from './schedule-draft.js';
import { WeekdayPicker } from './weekday-picker.js';
import { t } from '../messages/index.js';

const repeats = [
  { value: 'once', label: t('schedules.once') },
  { value: 'daily', label: t('schedules.daily') },
  { value: 'weekdays', label: t('schedules.weekdays') },
  { value: 'weekly', label: t('schedules.weekly') },
  { value: 'monthly', label: t('schedules.monthly') },
] as const satisfies readonly { value: Repeat; label: string }[];

const daysOfMonth = Array.from({ length: 31 }, (_, index) => ({
  value: String(index + 1),
  label: t('schedules.day-number', { number: index + 1 }),
}));

export interface ScheduleFormProps {
  initial: ScheduleDraft;
  /** 이 화면을 연 시각입니다. */
  now: number;
  workspaces: Snapshot['workspaces'];
  connectors: Snapshot['connectors'];
  /** 고를 수 있는 권한이 PC의 버전마다 다릅니다. */
  pc: Snapshot['pc'] | undefined;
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
  pc,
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
  const permissionOptions = permissionOptionsFor(pc);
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
        label={t('schedules.name')}
        placeholder={t('schedules.morning-briefing')}
        value={draft.name}
        maxLength={MAX_SCHEDULE_NAME}
        onChange={(event) => change({ name: event.target.value })}
      />
      <TextArea
        label={t('schedules.request')}
        placeholder={t('schedules.tell-me-whats')}
        value={draft.prompt}
        maxLength={MAX_PROMPT_LENGTH}
        onChange={(event) => change({ prompt: event.target.value })}
      />
      <Select
        label={t('schedules.repeat')}
        options={repeats}
        value={draft.repeat}
        onValueChange={(value) => {
          const repeat = repeats.find((option) => option.value === value)?.value;
          if (repeat) change({ repeat });
        }}
      />
      {draft.repeat === 'once' && (
        <TextField
          label={t('schedules.date')}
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
          label={t('schedules.date')}
          options={daysOfMonth}
          value={String(draft.dayOfMonth)}
          onValueChange={(value) => change({ dayOfMonth: Number(value) })}
          {...(draft.dayOfMonth > 28 && {
            hint: t('schedules.in-months-without-this-day'),
          })}
        />
      )}
      <TextField
        label={t('schedules.time')}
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
        noneLabel={t('schedules.no-folder')}
        onChange={(workspaceId) => change({ workspaceId })}
      />
      <RadioGroup
        label={t('schedules.permission')}
        hint={t('schedules.sending-paying-deleting-and-posting')}
        options={permissionOptions}
        value={draft.permissionMode}
        onValueChange={(value) => {
          const mode = permissionOptions.find((option) => option.value === value)?.value;
          if (mode) change({ permissionMode: mode });
        }}
      />
      {connectors.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="px-1 text-label font-semibold">{t('schedules.connectors')}</legend>
          <ConnectorSwitches
            connectors={connectors}
            selected={draft.connectorIds}
            onChange={(connectorIds) => change({ connectorIds })}
          />
        </fieldset>
      )}
      <Switch
        label={t('schedules.run-late')}
        description={t('schedules.if-pc-was-off')}
        checked={draft.missed === 'run_late'}
        onCheckedChange={(checked) => change({ missed: checked ? 'run_late' : 'skip' })}
      />
      {timing && <Forecast timing={timing} timeZone={draft.timeZone} now={now} />}
      {error !== undefined && <Banner tone="danger" role="alert" title={error} />}
      <Button type="submit" block loading={isSaving} disabled={!canSave}>
        {t('schedules.save')}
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
      label={t('schedules.time-zone')}
      hint={t('schedules.schedule-and-device-name', { deviceName })}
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
    return <Banner tone="danger" title={t('schedules.that-time-has-already-passed')} />;
  const runs = countRuns(timing, timeZone, now);
  return (
    <Banner
      tone="accent"
      title={t('schedules.next-run-time', { time: describeMoment(next, timeZone) })}
    >
      {timing.kind === 'once'
        ? t('schedules.runs-once-and-ends-run')
        : t('schedules.runs-times-in-next', { runs, days: FORECAST_DAYS })}
    </Banner>
  );
}
