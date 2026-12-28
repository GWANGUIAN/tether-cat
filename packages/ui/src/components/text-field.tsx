import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { Field, fieldBoxClass, useField, type FieldProps } from './field.js';

export interface TextFieldProps
  extends FieldProps, Omit<ComponentPropsWithRef<'input'>, 'size' | 'children'> {
  /** 입력 앞에 놓는 장식 아이콘입니다. */
  icon?: ReactNode;
  /** 입력 뒤에 놓는 버튼입니다. `IconButton`의 `sm` 크기가 맞습니다. */
  trailing?: ReactNode;
}

export function TextField({
  label,
  hideLabel,
  hint,
  error,
  icon,
  trailing,
  id,
  className,
  disabled,
  ...props
}: TextFieldProps) {
  const field = useField({ hint, error }, id);
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      field={field}
      className={className}
      {...(hideLabel !== undefined && { hideLabel })}
    >
      <div
        className={cn(
          fieldBoxClass,
          'flex min-h-12 items-center gap-2.5 px-4.5 focus-within:bg-bg focus-within:outline-focus',
          field.control['aria-invalid'] && 'outline-danger focus-within:outline-danger',
          disabled && 'opacity-45',
        )}
      >
        {icon !== undefined && (
          <span aria-hidden className="shrink-0 text-text-muted [&>svg]:size-5">
            {icon}
          </span>
        )}
        <input
          className="min-w-0 flex-1 self-stretch bg-transparent py-2.5 outline-none placeholder:text-text-muted disabled:cursor-not-allowed"
          disabled={disabled}
          {...field.control}
          {...props}
        />
        {trailing !== undefined && <span className="-mr-2.5 flex shrink-0">{trailing}</span>}
      </div>
    </Field>
  );
}
