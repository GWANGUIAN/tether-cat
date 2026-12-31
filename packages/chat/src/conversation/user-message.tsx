import { tr } from '@tethercat/protocol';
import { MessageBubble, type MessageDelivery, MessageGroup } from '@tethercat/ui';
import { type ChatActions, useChatActions } from '../chat-actions.js';
import { SentAttachments } from '../files/sent-attachments.js';
import { formatTime } from '../labels.js';
import type { Row } from './rows.js';

type UserRow = Extract<Row, { kind: 'user' }>;

export function UserMessage({ row, isOnline }: { row: UserRow; isOnline: boolean }) {
  const actions = useChatActions();
  return (
    <MessageGroup from="user" label={tr('내가 보냄', 'Sent by me')}>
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
        ? { status: 'sending', text: tr('보내는 중', 'Sending') }
        : {
            status: 'queued',
            text: tr('연결되면 보내요', 'Sends when connected'),
            actions: [remove(tr('취소', 'Cancel'))],
          };
    case 'uploading':
      return {
        status: 'sending',
        text: tr(
          `첨부 파일 보내는 중 ${String(Math.floor((message?.progress ?? 0) * 100))}%`,
          `Sending attachments ${String(Math.floor((message?.progress ?? 0) * 100))}%`,
        ),
        actions: [remove(tr('취소', 'Cancel'))],
      };
    case 'sending':
    case 'sent':
      return { status: 'sending', text: tr('보내는 중', 'Sending') };
    case 'pending':
      return { status: 'delivered', text: tr('전달됨', 'Delivered') };
    case 'next':
      return { status: 'delivered', text: tr('전달됨 · 곧 반영해요', 'Delivered · applied soon') };
    case 'received':
      return { status: 'delivered', statusLabel: tr('전달됨', 'Delivered'), text: formatTime(ts) };
    case 'held':
      return {
        status: 'queued',
        text: tr('다음 메시지와 함께 전해요', 'Goes with your next message'),
        actions: isOnline
          ? [
              {
                label: tr('취소', 'Cancel'),
                onSelect: () =>
                  void (
                    messageId !== undefined && client.cancelMessage(roomId, messageId).catch(report)
                  ),
              },
            ]
          : [],
      };
    case 'cancelled':
      return { status: 'cancelled', text: tr('취소했어요', 'Canceled') };
    case 'expired':
      return {
        status: 'queued',
        text: tr(
          '하루가 지난 메시지예요. 지금 보낼까요?',
          'This message is over a day old. Send it now?',
        ),
        actions: [send(tr('보내기', 'Send')), remove(tr('지우기', 'Delete'))],
      };
    case 'failed':
      return {
        status: 'failed',
        text: message?.error?.message ?? tr('보내지 못했습니다.', 'Couldn’t send.'),
        actions: [send(tr('다시 보내기', 'Send again')), remove(tr('지우기', 'Delete'))],
      };
  }
}
