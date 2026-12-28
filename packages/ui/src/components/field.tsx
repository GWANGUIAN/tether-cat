import { WarningCircleIcon } from '@phosphor-icons/react';
import { useId, type ReactNode } from 'react';
import { cn } from '../lib/cn.js';

/** 이름, 도움말, 오류가 있는 입력 요소가 함께 받는 props입니다. */
export interface FieldProps {
  label: string;
  /** 이름을 화면에서 숨기고 화면 낭독기에만 알립니다. */
  hideLabel?: boolean;
  hint?: ReactNode;
  /** 있으면 오류 상태가 되고 도움말 대신 보입니다. */
  error?: ReactNode;
}

interface FieldState {
  labelId: string;
  /** 입력 요소에 그대로 펼쳐 넣습니다. */
  control: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true };
}

/** 이름, 도움말, 오류를 입력 요소와 연결할 때 쓰는 id를 만듭니다. */
export function useField({ hint, error }: Pick<FieldProps, 'hint' | 'error'>, id?: string) {
  const generated = useId();
  const base = id ?? generated;
  const hasError = isFilled(error);
  const state: FieldState = {
    labelId: `${base}-label`,
    control: {
      id: base,
      ...((hasError || isFilled(hint)) && { 'aria-describedby': `${base}-message` }),
      ...(hasError && { 'aria-invalid': true }),
    },
  };
  return state;
}

export function Field({
  label,
  hideLabel = false,
  hint,
  error,
  field,
  labelAs = 'label',
  className,
  children,
}: FieldProps & {
  field: FieldState;
  /** 입력 요소가 여러 개라 `label`로 묶을 수 없으면 `span`을 씁니다. */
  labelAs?: 'label' | 'span';
  className?: string | undefined;
  children: ReactNode;
}) {
  const labelClass = cn('px-1 text-label font-semibold', hideLabel && 'sr-only');
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      {labelAs === 'label' ? (
        <label id={field.labelId} htmlFor={field.control.id} className={labelClass}>
          {label}
        </label>
      ) : (
        <span id={field.labelId} className={labelClass}>
          {label}
        </span>
      )}
      {children}
      <FieldMessage id={`${field.control.id}-message`} hint={hint} error={error} />
    </div>
  );
}

function FieldMessage({ id, hint, error }: { id: string; hint: ReactNode; error: ReactNode }) {
  if (isFilled(error)) {
    return (
      <p
        id={id}
        role="alert"
        className="motion-rise flex items-start gap-1.5 px-1 text-caption font-medium text-danger-strong"
      >
        <span className="flex h-[1lh] shrink-0 items-center">
          <WarningCircleIcon weight="fill" className="size-4" aria-hidden />
        </span>
        <span className="min-w-0">{error}</span>
      </p>
    );
  }
  if (isFilled(hint)) {
    return (
      <p id={id} className="px-1 text-caption text-text-muted">
        {hint}
      </p>
    );
  }
  return null;
}

function isFilled(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== '';
}

/** 글 입력, 선택 상자처럼 채워진 바탕을 가진 입력 요소의 모양입니다. */
export const fieldBoxClass = cn(
  'rounded-control bg-surface-strong text-body outline-2 -outline-offset-2 outline-transparent',
  'transition-[background-color,outline-color]',
);
