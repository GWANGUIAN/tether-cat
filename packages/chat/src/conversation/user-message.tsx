import { MessageBubble, type MessageDelivery, MessageGroup } from '@tethercat/ui';
import { type ChatActions, useChatActions } from '../chat-actions.js';
import { SentAttachments } from '../files/sent-attachments.js';
import { formatTime } from '../labels.js';
import type { Row } from './rows.js';
import { t } from '../messages/index.js';

type UserRow = Extract<Row, { kind: 'user' }>;

export function UserMessage({ row, isOnline }: { row: UserRow; isOnline: boolean }) {
  const actions = useChatActions();
  return (
    <MessageGroup from="user" label={t('conversation.sent-by-me')}>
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
        ? { status: 'sending', text: t('conversation.sending') }
        : {
            status: 'queued',
            text: t('conversation.sends-when-connected'),
            actions: [remove(t('conversation.cancel'))],
          };
    case 'uploading':
      return {
        status: 'sending',
        text: t('conversation.sending-attachments-percent', {
          percent: Math.floor((message?.progress ?? 0) * 100),
        }),
        actions: [remove(t('conversation.cancel'))],
      };
    case 'sending':
    case 'sent':
      return { status: 'sending', text: t('conversation.sending') };
    case 'pending':
      return { status: 'delivered', text: t('conversation.delivered') };
    case 'next':
      return { status: 'delivered', text: t('conversation.delivered-applied-soon') };
    case 'received':
      return {
        status: 'delivered',
        statusLabel: t('conversation.delivered'),
        text: formatTime(ts),
      };
    case 'held':
      return {
        status: 'queued',
        text: t('conversation.goes-with-your-next-message'),
        actions: isOnline
          ? [
              {
                label: t('conversation.cancel'),
                onSelect: () =>
                  void (
                    messageId !== undefined && client.cancelMessage(roomId, messageId).catch(report)
                  ),
              },
            ]
          : [],
      };
    case 'cancelled':
      return { status: 'cancelled', text: t('conversation.canceled') };
    case 'expired':
      return {
        status: 'queued',
        text: t('conversation.this-message-is-over-day'),
        actions: [send(t('conversation.send')), remove(t('conversation.delete'))],
      };
    case 'failed':
      return {
        status: 'failed',
        text: message?.error?.message ?? t('conversation.couldnt-send'),
        actions: [send(t('conversation.send-again')), remove(t('conversation.delete'))],
      };
  }
}
