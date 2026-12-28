import {
  ArrowClockwiseIcon,
  CheckIcon,
  ClockIcon,
  CloudSlashIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.js';
import { Button } from '../button.js';

export type MessageAuthor = 'user' | 'assistant';

export interface MessageGroupProps {
  from: MessageAuthor;
  /** 누가 쓴 글인지 화면 낭독기에 알립니다. 예: "내가 보냄" */
  label: string;
  /** 묶음 아래에 한 번만 보이는 시각입니다. */
  time?: string;
  /** `MessageBubble`과 카드입니다. */
  children: ReactNode;
  className?: string;
}

/** 이어서 보낸 글을 좁은 간격으로 묶습니다. */
export function MessageGroup({ from, label, time, children, className }: MessageGroupProps) {
  return (
    <article
      aria-label={label}
      className={cn(
        'flex min-w-0 flex-col gap-1.5',
        from === 'user' ? 'items-end' : 'items-stretch',
        className,
      )}
    >
      {children}
      {time !== undefined && (
        <p className="px-2 text-caption text-text-muted tabular-nums">{time}</p>
      )}
    </article>
  );
}

export interface MessageDelivery {
  /** `queued`는 연결되면 보내려고 폰에 보관한 상태입니다. */
  status: 'sending' | 'queued' | 'delivered' | 'failed';
  text: string;
  /** 실패했을 때 다시 보내는 버튼입니다. */
  retry?: { label: string; onRetry: () => void };
}

export interface MessageBubbleProps {
  from: MessageAuthor;
  /** 사용자의 글은 문자열을, 답변은 `Markdown`을 넣습니다. */
  children: ReactNode;
  delivery?: MessageDelivery | undefined;
  /** 답변이 아직 이어지는 중입니다. 화면 낭독기는 끝난 뒤에 읽습니다. */
  streaming?: boolean;
  className?: string;
}

export function MessageBubble({
  from,
  children,
  delivery,
  streaming = false,
  className,
}: MessageBubbleProps) {
  const isUser = from === 'user';
  const isUnsent = delivery?.status === 'queued' || delivery?.status === 'failed';
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', isUser ? 'max-w-[85%] items-end' : 'w-full')}>
      <div
        className={cn(
          'squircle min-w-0 rounded-card px-4 py-2.5',
          isUser ? 'bg-user-bubble whitespace-pre-wrap' : 'max-w-full self-start bg-surface',
          isUnsent && 'bg-surface-strong',
          className,
        )}
        {...(streaming && { 'aria-busy': true })}
      >
        {children}
      </div>
      {delivery && <Delivery {...delivery} />}
    </div>
  );
}

const deliveryIcon = {
  sending: ClockIcon,
  queued: CloudSlashIcon,
  delivered: CheckIcon,
  failed: WarningCircleIcon,
} satisfies Record<MessageDelivery['status'], unknown>;

function Delivery({ status, text, retry }: MessageDelivery) {
  const Icon = deliveryIcon[status];
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-2 px-2">
      <output
        className={cn(
          'flex items-center gap-1 text-caption',
          status === 'failed' ? 'font-medium text-danger-strong' : 'text-text-muted',
        )}
      >
        <Icon weight={status === 'failed' ? 'fill' : 'bold'} aria-hidden className="size-3.5" />
        {text}
      </output>
      {retry && (
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowClockwiseIcon weight="bold" />}
          onClick={retry.onRetry}
        >
          {retry.label}
        </Button>
      )}
    </div>
  );
}
