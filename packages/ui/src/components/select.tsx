import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react';
import { Select as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { Field, fieldBoxClass, useField, type FieldProps } from './field.js';
import { menuItemClass, menuSurfaceClass } from './menu-style.js';

export interface SelectOption {
  value: string;
  label: string;
  description?: ReactNode;
  disabled?: boolean;
}

export interface SelectProps
  extends FieldProps, Omit<ComponentPropsWithRef<typeof Primitive.Root>, 'children' | 'dir'> {
  options: readonly SelectOption[];
  placeholder?: string;
  id?: string;
  className?: string;
}

export function Select({
  label,
  hideLabel,
  hint,
  error,
  options,
  placeholder,
  id,
  className,
  ...props
}: SelectProps) {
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
      <Primitive.Root {...props}>
        <Primitive.Trigger
          className={cn(
            fieldBoxClass,
            'group flex min-h-12 w-full items-center justify-between gap-2 py-2.5 pr-4 pl-4.5 text-left',
            'focus-visible:outline-focus data-placeholder:text-text-muted',
            'disabled:cursor-not-allowed disabled:opacity-45',
            field.control['aria-invalid'] && 'outline-danger',
          )}
          {...field.control}
        >
          <span className="min-w-0">
            <Primitive.Value placeholder={placeholder} />
          </span>
          <Primitive.Icon asChild>
            <CaretDownIcon
              weight="bold"
              className="size-4 shrink-0 text-text-muted transition-[rotate] duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            />
          </Primitive.Icon>
        </Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content
            position="popper"
            sideOffset={8}
            collisionPadding={12}
            className={cn(
              menuSurfaceClass,
              'max-h-(--radix-select-content-available-height) w-(--radix-select-trigger-width) origin-(--radix-select-content-transform-origin)',
            )}
          >
            <Primitive.Viewport>
              {options.map((option) => (
                <Primitive.Item
                  key={option.value}
                  value={option.value}
                  // Radix는 이름만 읽게 합니다. 화면에 보이는 설명까지 함께 읽도록 되돌립니다.
                  aria-labelledby={undefined}
                  disabled={option.disabled === true}
                  className={cn(
                    menuItemClass,
                    'justify-between data-[state=checked]:font-semibold',
                  )}
                >
                  <span className="flex min-w-0 flex-col">
                    <Primitive.ItemText>{option.label}</Primitive.ItemText>
                    {option.description !== undefined && (
                      <span className="text-caption font-normal text-text-muted">
                        {option.description}
                      </span>
                    )}
                  </span>
                  <Primitive.ItemIndicator>
                    <CheckIcon weight="bold" className="size-4.5 text-primary-strong" />
                  </Primitive.ItemIndicator>
                </Primitive.Item>
              ))}
            </Primitive.Viewport>
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </Field>
  );
}
