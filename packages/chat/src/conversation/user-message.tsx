import { MessageBubble, type MessageDelivery, MessageGroup } from '@tethercat/ui';
import { type ChatActions, useChatActions } from '../chat-actions.js';
import { SentAttachments } from '../files/sent-attachments.js';
import { formatTime } from '../labels.js';
import type { Row } from './rows.js';

type UserRow = Extract<Row, { kind: 'user' }>;

export function UserMessage({ row, isOnline }: { row: UserRow; isOnline: boolean }) {
  const actions = useChatActions();
  return (
    <MessageGroup from="user" label="내가 보냄">
      <MessageBubble
        from="user"
        className={row.status === 'cancelled' ? 'text-text-muted line-through' : ''}
        {...(row.attachments.length > 0 && {
          attachments: <SentAttachments files={row.attachments} />,
        })}
        delivery={row.isLast ? deliveryOf(row, isOnline, actions) : undefined}
      >
        {row.text}
      </MessageBubble>
    </MessageGroup>
  );
}

function deliveryOf(
  { status, ts, message, messageId }: UserRow,
  isOnline: boolean,
  { client, roomId, report }: ChatActions,
): MessageDelivery {
  const { outbox } = client;
  const remove = (label: string) => ({
    label,
    onSelect: () => void (message && outbox.discard(message.id).catch(report)),
  });
  const send = (label: string) => ({
    label,
    onSelect: () => void (message && outbox.retry(message.id).catch(report)),
  });
  switch (status) {
    case 'queued':
      return isOnline
        ? { status: 'sending', text: '보내는 중' }
        : { status: 'queued', text: '연결되면 보내요', actions: [remove('취소')] };
    case 'uploading':
      return {
        status: 'sending',
        text: `첨부 파일 보내는 중 ${String(Math.floor((message?.progress ?? 0) * 100))}%`,
        actions: [remove('취소')],
      };
    case 'sending':
    case 'sent':
      return { status: 'sending', text: '보내는 중' };
    case 'pending':
      return { status: 'delivered', text: '전달됨' };
    case 'next':
      return { status: 'delivered', text: '전달됨 · 곧 반영해요' };
    case 'received':
      return { status: 'delivered', statusLabel: '전달됨', text: formatTime(ts) };
    case 'held':
      return {
        status: 'queued',
        text: '다음 메시지와 함께 전해요',
        actions: isOnline
          ? [
              {
                label: '취소',
                onSelect: () =>
                  void (
                    messageId !== undefined && client.cancelMessage(roomId, messageId).catch(report)
                  ),
              },
            ]
          : [],
      };
    case 'cancelled':
      return { status: 'cancelled', text: '취소했어요' };
    case 'expired':
      return {
        status: 'queued',
        text: '하루가 지난 메시지예요. 지금 보낼까요?',
        actions: [send('보내기'), remove('지우기')],
      };
    case 'failed':
      return {
        status: 'failed',
        text: message?.error?.message ?? '보내지 못했습니다.',
        actions: [send('다시 보내기'), remove('지우기')],
      };
  }
}
