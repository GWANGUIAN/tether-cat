import { unstable_OneTimePasswordField as Primitive } from 'radix-ui';
import { Fragment, type ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';
import { Field, fieldBoxClass, useField, type FieldProps } from './field.js';

export interface OtpInputProps
  extends
    FieldProps,
    Omit<
      ComponentPropsWithRef<typeof Primitive.Root>,
      'children' | 'asChild' | 'dir' | 'orientation'
    > {
  /** 자릿수입니다. */
  length?: number;
  /** 칸마다 화면 낭독기가 읽을 말을 만듭니다. `position`은 1부터 시작합니다. */
  getCellLabel: (position: number, length: number) => string;
}

/** 한 칸에 붙여 넣어도 모든 칸이 채워지고, 문자로 받은 번호의 자동 완성을 지원합니다. */
export function OtpInput({
  label,
  hideLabel,
  hint,
  error,
  length = 6,
  getCellLabel,
  id,
  className,
  ...props
}: OtpInputProps) {
  const field = useField({ hint, error }, id);
  const { 'aria-invalid': invalid, ...control } = field.control;
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      field={field}
      labelAs="span"
      className={className}
      {...(hideLabel !== undefined && { hideLabel })}
    >
      <Primitive.Root
        className="flex w-full max-w-92 items-center gap-1.5"
        aria-labelledby={field.labelId}
        {...control}
        {...props}
      >
        {Array.from({ length }, (_, index) => (
          <Fragment key={index}>
            {/* 절반마다 끊어 읽기 쉽게 합니다. */}
            {length >= 6 && index === length / 2 && (
              <span aria-hidden className="h-0.75 w-2 shrink-0 rounded-full bg-control" />
            )}
            <Primitive.Input
              index={index}
              aria-label={getCellLabel(index + 1, length)}
              className={cn(
                fieldBoxClass,
                'h-14 w-0 min-w-0 flex-1 rounded-md text-center text-title font-bold tabular-nums',
                'focus:bg-bg focus:outline-focus disabled:cursor-not-allowed disabled:opacity-45',
                invalid && 'outline-danger focus:outline-danger',
              )}
              {...(invalid && { 'aria-invalid': true })}
            />
          </Fragment>
        ))}
        <Primitive.HiddenInput />
      </Primitive.Root>
    </Field>
  );
}
