import { tr } from '@tethercat/protocol';
import { cn } from '@tethercat/ui';

const weekdays = [
  { day: 1, name: tr('월', 'Mon') },
  { day: 2, name: tr('화', 'Tue') },
  { day: 3, name: tr('수', 'Wed') },
  { day: 4, name: tr('목', 'Thu') },
  { day: 5, name: tr('금', 'Fri') },
  { day: 6, name: tr('토', 'Sat') },
  { day: 0, name: tr('일', 'Sun') },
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
      <legend className="mb-2 px-1 text-label font-semibold">{tr('요일', 'Days')}</legend>
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map(({ day, name }) => {
          const isPicked = days.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-label={tr(`${name}요일`, name)}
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
