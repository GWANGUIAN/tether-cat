import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.js';
import { MascotStatus, type MascotState } from './mascot-status.js';

export interface ChatHeaderProps {
  title: string;
  state: MascotState;
  /** 지금 상태를 적은 짧은 문장입니다. 예: "메일을 찾는 중" */
  statusText: string;
  /** 뒤로 가기나 메뉴 버튼입니다. */
  leading?: ReactNode;
  /** 검색이나 더 보기 버튼입니다. */
  trailing?: ReactNode;
  className?: string;
}

/** 위에 떠 있고, 지나가는 내용은 뒤로 흐려집니다. */
export function ChatHeader({
  title,
  state,
  statusText,
  leading,
  trailing,
  className,
}: ChatHeaderProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-10 flex items-center gap-2 px-3 pt-[max(8px,env(safe-area-inset-top))] pb-2',
        'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:-bottom-4 before:-z-10',
        'before:bg-bg/85 before:backdrop-blur-md before:[mask-image:linear-gradient(black_70%,transparent)]',
        className,
      )}
    >
      {leading}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <MascotStatus state={state} size={40} />
        <div className="min-w-0">
          <h1 className="text-body leading-snug font-bold">{title}</h1>
          <output className="block text-caption text-text-muted">{statusText}</output>
        </div>
      </div>
      {trailing}
    </header>
  );
}
