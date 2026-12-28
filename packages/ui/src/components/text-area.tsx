import type { ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';
import { Field, fieldBoxClass, useField, type FieldProps } from './field.js';

export interface TextAreaProps
  extends FieldProps, Omit<ComponentPropsWithRef<'textarea'>, 'children'> {}

/** 내용에 맞춰 높이가 늘어납니다. `rows`는 처음 높이이고, 최대 높이를 넘으면 안에서 스크롤합니다. */
export function TextArea({
  label,
  hideLabel,
  hint,
  error,
  id,
  className,
  rows = 3,
  ...props
}: TextAreaProps) {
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
      <textarea
        rows={rows}
        className={cn(
          fieldBoxClass,
          'field-sizing-content max-h-80 w-full resize-none rounded-card px-4.5 py-3',
          'placeholder:text-text-muted focus:bg-bg focus:outline-focus',
          'disabled:cursor-not-allowed disabled:opacity-45',
          field.control['aria-invalid'] && 'outline-danger focus:outline-danger',
        )}
        style={{ minHeight: `calc(${String(rows)}lh + 24px)` }}
        {...field.control}
        {...props}
      />
    </Field>
  );
}
