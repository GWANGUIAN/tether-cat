import { type ReactNode, useState } from 'react';
import { Button } from '../button.js';
import { TextField } from '../text-field.js';

export interface PcNameFormProps {
  name: string;
  label: string;
  hint: ReactNode;
  /** 비웠을 때 쓰는 이름입니다. */
  placeholder?: string | undefined;
  submitLabel: string;
  maxLength: number;
  /** 지금 바꿀 수 없으면 입력을 막습니다. 이유는 `hint`에 적습니다. */
  disabled?: boolean;
  pending?: boolean;
  error?: ReactNode;
  onSubmit: (name: string) => void;
}

/** PC 이름을 바꿉니다. 폰의 판과 PC 앱의 창에 함께 씁니다. */
export function PcNameForm({
  name,
  label,
  hint,
  placeholder,
  submitLabel,
  maxLength,
  disabled = false,
  pending = false,
  error,
  onSubmit,
}: PcNameFormProps) {
  const [value, setValue] = useState(name);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled && !pending) onSubmit(value);
      }}
    >
      <TextField
        label={label}
        hint={hint}
        error={error}
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => setValue(event.target.value)}
        {...(placeholder !== undefined && { placeholder })}
      />
      <Button type="submit" size="lg" block disabled={disabled} loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
