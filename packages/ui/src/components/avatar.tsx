import { Avatar as Primitive } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { softToneClass, type ControlSize, type Tone } from '../lib/variants.js';

const sizeClass: Record<ControlSize, string> = {
  sm: 'size-8 rounded-sm text-caption',
  md: 'size-11 rounded-md text-label',
  lg: 'size-16 rounded-card text-title',
};

export interface AvatarProps extends Omit<
  ComponentPropsWithRef<typeof Primitive.Root>,
  'children' | 'asChild'
> {
  src?: string;
  /** 그림의 설명입니다. 옆에 이름이 적혀 있으면 빈 글자를 넣습니다. */
  alt: string;
  /** 그림이 없거나 불러오지 못했을 때 보이는 아이콘이나 한두 글자입니다. */
  fallback: ReactNode;
  size?: ControlSize;
  tone?: Tone;
}

export function Avatar({
  src,
  alt,
  fallback,
  size = 'md',
  tone = 'neutral',
  className,
  ...props
}: AvatarProps) {
  return (
    <Primitive.Root
      className={cn('squircle inline-flex shrink-0 overflow-hidden', sizeClass[size], className)}
      {...props}
    >
      {src !== undefined && (
        <Primitive.Image
          src={src}
          alt={alt}
          className={cn('size-full object-cover', softToneClass[tone])}
        />
      )}
      <Primitive.Fallback
        {...(alt === '' ? { 'aria-hidden': true } : { role: 'img', 'aria-label': alt })}
        className={cn(
          'grid size-full place-items-center font-semibold [&>svg]:size-[55%]',
          softToneClass[tone],
        )}
      >
        {fallback}
      </Primitive.Fallback>
    </Primitive.Root>
  );
}
