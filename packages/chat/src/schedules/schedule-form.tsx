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
  { value: 'once', label: '한 번' },
  { value: 'daily', label: '매일' },
  { value: 'weekdays', label: '평일' },
  { value: 'weekly', label: '매주' },
  { value: 'monthly', label: '매월' },
] as const satisfies readonly { value: Repeat; label: string }[];

const daysOfMonth = Array.from({ length: 31 }, (_, index) => ({
  value: String(index + 1),
  label: `${String(index + 1)}일`,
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
        label="이름"
        placeholder="아침 일정"
        value={draft.name}
        maxLength={MAX_SCHEDULE_NAME}
        onChange={(event) => change({ name: event.target.value })}
      />
      <TextArea
        label="할 일"
        placeholder="오늘 일정을 알려 줘"
        value={draft.prompt}
        maxLength={MAX_PROMPT_LENGTH}
        onChange={(event) => change({ prompt: event.target.value })}
      />
      <Select
        label="반복"
        options={repeats}
        value={draft.repeat}
        onValueChange={(value) => {
          const repeat = repeats.find((option) => option.value === value)?.value;
          if (repeat) change({ repeat });
        }}
      />
      {draft.repeat === 'once' && (
        <TextField
          label="날짜"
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
          label="날짜"
          options={daysOfMonth}
          value={String(draft.dayOfMonth)}
          onValueChange={(value) => change({ dayOfMonth: Number(value) })}
          {...(draft.dayOfMonth > 28 && { hint: '이 날짜가 없는 달에는 마지막 날에 실행해요.' })}
        />
      )}
      <TextField
        label="시각"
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
        noneLabel="폴더 없이"
        onChange={(workspaceId) => change({ workspaceId })}
      />
      <RadioGroup
        label="권한"
        hint="보내기, 결제, 삭제, 게시는 어떤 권한이든 승인해야 실행해요."
        options={permissionOptions}
        value={draft.permissionMode}
        onValueChange={(value) => {
          const mode = permissionOptions.find((option) => option.value === value)?.value;
          if (mode) change({ permissionMode: mode });
        }}
      />
      {connectors.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="px-1 text-label font-semibold">연동</legend>
          <ConnectorSwitches
            connectors={connectors}
            selected={draft.connectorIds}
            onChange={(connectorIds) => change({ connectorIds })}
          />
        </fieldset>
      )}
      <Switch
        label="늦게라도 실행"
        description="PC가 꺼져 있어 놓쳤으면 켜졌을 때 한 번 실행해요. 끄면 건너뛰고 알려 줘요."
        checked={draft.missed === 'run_late'}
        onCheckedChange={(checked) => change({ missed: checked ? 'run_late' : 'skip' })}
      />
      {timing && <Forecast timing={timing} timeZone={draft.timeZone} now={now} />}
      {error !== undefined && <Banner tone="danger" role="alert" title={error} />}
      <Button type="submit" block loading={isSaving} disabled={!canSave}>
        저장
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
      label="시간대"
      hint={`예약과 ${deviceName}의 시간대가 달라요.`}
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
  if (next === undefined) return <Banner tone="danger" title="이미 지난 시각이에요" />;
  const runs = countRuns(timing, timeZone, now);
  return (
    <Banner tone="accent" title={`다음 실행: ${describeMoment(next, timeZone)}`}>
      {timing.kind === 'once'
        ? '한 번 실행하고 끝나요. 실행할 때 Claude 사용 한도를 써요.'
        : `앞으로 ${String(FORECAST_DAYS)}일 동안 ${String(runs)}번 실행해요. 실행할 때마다 Claude 사용 한도를 써요.`}
    </Banner>
  );
}
