import { RadioGroup as Primitive } from 'radix-ui';
import { useId, type ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';
import { ChoiceRow, describedBy, type ChoiceText } from './choice-row.js';
import { Field, useField, type FieldProps } from './field.js';

export interface RadioOption extends ChoiceText {
  value: string;
  disabled?: boolean;
}

export interface RadioGroupProps
  extends
    FieldProps,
    Omit<ComponentPropsWithRef<typeof Primitive.Root>, 'children' | 'asChild' | 'dir'> {
  options: readonly RadioOption[];
}

export function RadioGroup({
  label,
  hideLabel,
  hint,
  error,
  options,
  id,
  className,
  ...props
}: RadioGroupProps) {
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
        className="flex flex-col px-1"
        aria-labelledby={field.labelId}
        {...control}
        {...(invalid && { 'aria-invalid': true })}
        {...props}
      >
        {options.map((option) => (
          <RadioRow
            key={option.value}
            option={option}
            invalid={invalid === true}
            groupDisabled={props.disabled === true}
          />
        ))}
      </Primitive.Root>
    </Field>
  );
}

function RadioRow({
  option,
  invalid,
  groupDisabled,
}: {
  option: RadioOption;
  invalid: boolean;
  groupDisabled: boolean;
}) {
  const id = useId();
  const disabled = groupDisabled || option.disabled === true;
  return (
    <ChoiceRow
      id={id}
      label={option.label}
      description={option.description}
      controlAt="start"
      disabled={disabled}
    >
      <Primitive.Item
        id={id}
        value={option.value}
        disabled={disabled}
        className={cn(
          'group pressable focus-ring hit-area grid size-6 place-items-center rounded-full',
          'border-2 border-control data-[state=checked]:border-primary data-[state=checked]:bg-primary',
          'disabled:cursor-not-allowed',
          invalid && 'border-danger',
        )}
        {...describedBy(id, option.description)}
      >
        <span
          className={cn(
            'size-2.5 scale-0 rounded-full bg-on-primary opacity-0 transition-[scale,opacity] duration-240 ease-spring',
            'group-data-[state=checked]:scale-100 group-data-[state=checked]:opacity-100',
            'motion-reduce:scale-100 motion-reduce:transition-opacity',
          )}
        />
      </Primitive.Item>
    </ChoiceRow>
  );
}
