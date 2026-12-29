import { cn } from '../lib/cn.js';

/** 선택 상자와 메뉴가 함께 쓰는 떠 있는 판입니다. */
export const menuSurfaceClass = cn(
  'motion-pop squircle z-50 overflow-x-hidden overflow-y-auto rounded-card bg-elevated p-1.5 text-text shadow-float',
);

export const menuItemClass = cn(
  'flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-label outline-none select-none',
  'transition-colors duration-100 data-highlighted:bg-surface-strong',
  'compact:min-h-9 compact:gap-2.5 compact:py-1.5',
  'data-disabled:cursor-not-allowed data-disabled:opacity-40',
);
