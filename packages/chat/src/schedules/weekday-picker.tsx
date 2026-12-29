import { cn } from '@tethercat/ui';

const weekdays = [
  { day: 1, name: '월' },
  { day: 2, name: '화' },
  { day: 3, name: '수' },
  { day: 4, name: '목' },
  { day: 5, name: '금' },
  { day: 6, name: '토' },
  { day: 0, name: '일' },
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
      <legend className="mb-2 px-1 text-label font-semibold">요일</legend>
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map(({ day, name }) => {
          const isPicked = days.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-label={`${name}요일`}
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
