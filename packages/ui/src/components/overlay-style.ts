import { cn } from '../lib/cn.js';

/** 창에 자체 상단바가 있는 앱은 `--titlebar-height`를 정합니다. 대화상자가 떠도 창을 옮기고 닫을 수 있습니다. */

/** 대화상자를 감싸는 막입니다. 글자를 크게 해 대화상자가 화면보다 길어지면 막이 스크롤됩니다. */
export const scrimClass = cn(
  'motion-fade fixed inset-x-0 top-(--titlebar-height,0px) bottom-0 z-40 grid place-items-center overflow-y-auto bg-scrim p-4',
);

export const dialogPanelClass = cn(
  'motion-pop squircle flex max-h-[calc(100dvh-32px-var(--titlebar-height,0px))] w-full flex-col overflow-hidden rounded-sheet bg-elevated text-text shadow-float outline-none',
);
