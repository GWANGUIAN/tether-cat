import { cn } from '@tethercat/ui';
import { t } from '../messages/index.js';

const weekdays = [
  { day: 1, name: t('schedules.mon') },
  { day: 2, name: t('schedules.tue') },
  { day: 3, name: t('schedules.wed') },
  { day: 4, name: t('schedules.thu') },
  { day: 5, name: t('schedules.fri') },
  { day: 6, name: t('schedules.sat') },
  { day: 0, name: t('schedules.sun') },
] as const;

export interface WeekdayPickerProps {
  /** 0은 일요일입니다. */
  days: readonly number[];
  onChange: (days: number[]) => void;
}

/** 요일을 여러 개 고릅니다. */
export function WeekdayPicker({ days, onChange }: WeekdayPickerProps) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 px-1 text-label font-semibold">{t('schedules.days')}</legend>
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map(({ day, name }) => {
          const isPicked = days.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-label={t('schedules.weekday-name', { name })}
              aria-pressed={isPicked}
              onClick={() =>
                onChange(isPicked ? days.filter((other) => other !== day) : [...days, day])
              }
              className={cn(
                'pressable focus-ring min-h-11 rounded-control text-label font-semibold',
                isPicked ? 'bg-primary text-on-primary' : 'bg-surface-strong text-text',
              )}
            >
              {name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
