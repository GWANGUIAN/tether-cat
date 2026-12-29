import type { ReactNode } from 'react';
import { useId } from 'react';
import { cn } from '../../lib/cn.js';
import { softToneClass, type Tone } from '../../lib/variants.js';
import { cardClass } from '../card-style.js';

/** 사용자의 답을 기다리는 카드의 공통 틀입니다. */
export function RequestCard({
  tone,
  icon,
  eyebrow,
  title,
  statusText,
  children,
  footer,
  className,
}: {
  tone: Tone;
  icon: ReactNode;
  /** 요청의 종류입니다. 예: "메일 보내기" */
  eyebrow: string;
  title: string;
  statusText: string;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string | undefined;
}) {
  const titleId = useId();
  return (
    <article aria-labelledby={titleId} className={cn(cardClass, 'flex flex-col gap-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className={cn(
            'squircle grid size-11 shrink-0 place-items-center rounded-md [&>svg]:size-6 compact:size-9 compact:rounded-sm compact:[&>svg]:size-5',
            softToneClass[tone],
          )}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-caption font-medium text-text-muted">{eyebrow}</p>
          <p id={titleId} className="leading-snug font-bold">
            {title}
          </p>
        </div>
      </div>
      {children}
      <output className="text-caption text-text-muted tabular-nums">{statusText}</output>
      {footer}
    </article>
  );
}
