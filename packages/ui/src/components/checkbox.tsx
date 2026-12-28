import { Checkbox as Primitive } from 'radix-ui';
import { useId, type ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';
import { ChoiceRow, describedBy, type ChoiceText } from './choice-row.js';

export interface CheckboxProps
  extends ChoiceText, Omit<ComponentPropsWithRef<typeof Primitive.Root>, 'children' | 'asChild'> {
  invalid?: boolean;
}

export function Checkbox({
  label,
  description,
  id,
  invalid = false,
  className,
  ...props
}: CheckboxProps) {
  const generated = useId();
  const controlId = id ?? generated;
  return (
    <ChoiceRow
      id={controlId}
      label={label}
      description={description}
      controlAt="start"
      disabled={props.disabled}
      className={className}
    >
      <Primitive.Root
        id={controlId}
        className={cn(
          'group pressable focus-ring hit-area grid size-6 place-items-center rounded-[8px] text-on-primary',
          'border-2 border-control data-[state=checked]:border-primary data-[state=checked]:bg-primary',
          'data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary',
          'disabled:cursor-not-allowed',
          invalid && 'border-danger',
        )}
        {...(invalid && { 'aria-invalid': true })}
        {...describedBy(controlId, description)}
        {...props}
      >
        <Primitive.Indicator asChild>
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4"
          >
            <path
              d="M3.2 8.6 6.6 12l6.2-7.4"
              pathLength={1}
              className="motion-draw group-data-[state=indeterminate]:hidden"
            />
            <path
              d="M4 8h8"
              pathLength={1}
              className="motion-draw hidden group-data-[state=indeterminate]:block"
            />
          </svg>
        </Primitive.Indicator>
      </Primitive.Root>
    </ChoiceRow>
  );
}
