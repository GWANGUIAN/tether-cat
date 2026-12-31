import type { KeyboardEvent, PointerEvent } from 'react';
import { changeSidebar, SIDEBAR_WIDTH } from './sidebar-layout.js';
import { t } from '../../../messages/index.js';

const STEP = 16;
const clamp = (width: number) =>
  Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, Math.round(width)));

function drag({ currentTarget, pointerId, clientX }: PointerEvent<HTMLElement>): void {
  if (currentTarget.hasPointerCapture(pointerId)) changeSidebar({ width: clamp(clientX) });
}

/** 끌거나 화살표 키로 목록의 폭을 바꿉니다. 두 번 누르면 처음 폭으로 돌아갑니다. */
export function SidebarResizer({ width }: { width: number }) {
  const move = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    changeSidebar({ width: clamp(width + step) });
  };
  return (
    // 폭을 조절하는 구분선은 초점을 받고 키보드로 움직이는 표준 위젯이며, `hr`에는 넣을 수 없습니다.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="separator"
      aria-label={t('rooms.chat-list-width')}
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={SIDEBAR_WIDTH.min}
      aria-valuemax={SIDEBAR_WIDTH.max}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:transition-colors hover:after:bg-line focus-visible:after:bg-focus active:after:bg-focus"
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={drag}
      onKeyDown={move}
      onDoubleClick={() => changeSidebar({ width: SIDEBAR_WIDTH.default })}
    />
  );
}
