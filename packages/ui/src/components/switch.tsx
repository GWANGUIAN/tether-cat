import { Switch as Primitive } from 'radix-ui';
import { useId, type ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';
import { ChoiceRow, describedBy, type ChoiceText } from './choice-row.js';

export interface SwitchProps
  extends ChoiceText, Omit<ComponentPropsWithRef<typeof Primitive.Root>, 'children' | 'asChild'> {}

/** 누르면 바로 적용되는 설정에 씁니다. 저장 버튼이 따로 있으면 `Checkbox`를 씁니다. */
export function Switch({ label, description, id, className, ...props }: SwitchProps) {
  const generated = useId();
  const controlId = id ?? generated;
  return (
    <ChoiceRow
      id={controlId}
      label={label}
      description={description}
      controlAt="end"
      disabled={props.disabled}
      className={className}
    >
      <Primitive.Root
        id={controlId}
        className={cn(
          'group focus-ring hit-area h-7.5 w-12.5 shrink-0 rounded-full bg-control p-[3px] transition-colors duration-200',
          'data-[state=checked]:bg-primary disabled:cursor-not-allowed',
        )}
        {...describedBy(controlId, description)}
        {...props}
      >
        {/* 누르는 동안 손잡이가 가는 방향으로 늘어납니다. */}
        <Primitive.Thumb
          className={cn(
            'block h-6 w-6 rounded-full bg-on-primary shadow-thumb',
            'transition-[translate,width] duration-240 ease-spring motion-reduce:transition-none',
            'data-[state=checked]:translate-x-5',
            'motion-safe:group-active:not-group-disabled:w-7 motion-safe:group-active:not-group-disabled:data-[state=checked]:translate-x-4',
          )}
        />
      </Primitive.Root>
    </ChoiceRow>
  );
}
