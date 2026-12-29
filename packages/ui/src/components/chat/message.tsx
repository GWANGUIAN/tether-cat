import {
  CheckIcon,
  ClockIcon,
  CloudSlashIcon,
  ProhibitIcon,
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
  status: 'sending' | 'queued' | 'delivered' | 'failed' | 'cancelled';
  text: string;
  /** `text`가 시각일 때처럼 아이콘의 뜻을 화면 낭독기에 알릴 말입니다. */
  statusLabel?: string;
  /** 다시 보내기, 취소처럼 할 수 있는 일입니다. */
  actions?: readonly { label: string; onSelect: () => void }[];
}

export interface MessageBubbleProps {
  from: MessageAuthor;
  /** 사용자의 글은 문자열을, 답변은 `Markdown`을 넣습니다. */
  children?: ReactNode;
  /** 글 위에 놓는 사진과 파일입니다. 글 없이 이것만 보낼 수도 있습니다. */
  attachments?: ReactNode;
  delivery?: MessageDelivery | undefined;
  /** 답변이 아직 이어지는 중입니다. 화면 낭독기는 끝난 뒤에 읽습니다. */
  streaming?: boolean;
  className?: string;
}

export function MessageBubble({
  from,
  children,
  attachments,
  delivery,
  streaming = false,
  className,
}: MessageBubbleProps) {
  const isUser = from === 'user';
  const isUnsent = delivery?.status === 'queued' || delivery?.status === 'failed';
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1',
        isUser ? 'max-w-[85%] items-end compact:max-w-[75%]' : 'w-full',
      )}
    >
      {attachments}
      {(attachments === undefined || (children !== undefined && children !== '')) && (
        <div
          className={cn(
            'squircle min-w-0 rounded-card px-4 py-2.5 text-chat',
            isUser
              ? 'bg-user-bubble whitespace-pre-wrap' // 넓은 화면에서는 긴 답변을 회색 상자에 가두지 않고 문서처럼 보입니다.
              : 'max-w-full self-start bg-surface compact:bg-transparent compact:px-1 compact:py-1',
            isUnsent && 'bg-surface-strong',
            className,
          )}
          {...(streaming && { 'aria-busy': true })}
        >
          {children}
        </div>
      )}
      {delivery && <Delivery {...delivery} />}
    </div>
  );
}

const deliveryIcon = {
  sending: ClockIcon,
  queued: CloudSlashIcon,
  delivered: CheckIcon,
  failed: WarningCircleIcon,
  cancelled: ProhibitIcon,
} satisfies Record<MessageDelivery['status'], unknown>;

function Delivery({ status, text, statusLabel, actions = [] }: MessageDelivery) {
  const Icon = deliveryIcon[status];
  // 보낼 때마다 읽으면 답변을 듣는 데 방해가 되어, 실패만 화면 낭독기에 바로 알립니다.
  const Text = status === 'failed' ? 'output' : 'span';
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-4 px-2">
      <Text
        className={cn(
          'flex items-center gap-1 text-caption tabular-nums',
          status === 'failed' ? 'font-medium text-danger-strong' : 'text-text-muted',
        )}
      >
        <Icon weight={status === 'failed' ? 'fill' : 'bold'} aria-hidden className="size-3.5" />
        {statusLabel !== undefined && <span className="sr-only">{statusLabel}</span>}
        {text}
      </Text>
      {actions.map(({ label, onSelect }) => (
        // 버튼이 생기거나 없어져도 줄의 높이가 바뀌지 않게 하고, 다음 줄로 넘어가면 `gap-y`로 띄웁니다.
        <Button key={label} size="sm" variant="ghost" className="-my-2" onClick={onSelect}>
          {label}
        </Button>
      ))}
    </div>
  );
}
