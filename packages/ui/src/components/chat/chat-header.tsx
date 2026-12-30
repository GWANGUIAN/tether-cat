import { DesktopTowerIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.js';
import { MascotStatus, type MascotState } from './mascot-status.js';

export interface ChatHeaderProps {
  title: string;
  state: MascotState;
  /** 지금 상태를 적은 짧은 문장입니다. 예: "메일을 찾는 중" */
  statusText: string;
  /** 어느 PC의 채팅인지입니다. PC가 여러 대일 때만 넣습니다. */
  place?: string | undefined;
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
  place,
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
          <div className="flex gap-x-1.5 text-caption text-text-muted">
            {place !== undefined && (
              // 이름이 길어도 상태가 같은 줄에 남게 합니다.
              <span className="inline-flex max-w-[60%] shrink-0 items-center self-start gap-1 font-medium">
                <DesktopTowerIcon weight="fill" aria-hidden className="size-3.5 shrink-0" />
                <span data-allow-clamp className="line-clamp-1 break-all">
                  {place}
                </span>
                <span aria-hidden>·</span>
              </span>
            )}
            <output className="min-w-0">{statusText}</output>
          </div>
        </div>
      </div>
      {trailing}
    </header>
  );
}
