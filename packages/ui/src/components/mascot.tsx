import type { ComponentPropsWithRef } from 'react';
import { cn } from '../lib/cn.js';

export type MascotPose =
  | 'face'
  | 'hello'
  | 'thinking'
  | 'working'
  | 'waiting'
  | 'done'
  | 'error'
  | 'sleeping'
  | 'connect'
  | 'empty-chat'
  | 'folder'
  | 'connectors'
  | 'notification';

export interface MascotProps extends Omit<
  ComponentPropsWithRef<'img'>,
  'src' | 'srcSet' | 'sizes' | 'width' | 'height' | 'alt'
> {
  pose: MascotPose;
  /** 화면에 보이는 크기(px)입니다. 알맞은 해상도를 골라 불러옵니다. */
  size: number;
  /** 옆에 같은 뜻의 글이 있으면 생략합니다. */
  alt?: string;
}

/** 그림은 `scripts/build-brand-images.ts`가 만듭니다. */
export function Mascot({ pose, size, alt = '', className, ...props }: MascotProps) {
  const small = new URL(`../../assets/cat/${pose}-96.webp`, import.meta.url).href;
  const medium = new URL(`../../assets/cat/${pose}-256.webp`, import.meta.url).href;
  const large = new URL(`../../assets/cat/${pose}-640.webp`, import.meta.url).href;
  return (
    <img
      src={medium}
      srcSet={`${small} 96w, ${medium} 256w, ${large} 640w`}
      sizes={`${String(size)}px`}
      width={size}
      height={size}
      alt={alt}
      draggable={false}
      className={cn('shrink-0 select-none', className)}
      {...props}
    />
  );
}
