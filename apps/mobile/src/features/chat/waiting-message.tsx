import type { OutboxMessage, SyncClient } from '@tethercat/client';
import { MessageBubble, MessageGroup } from '@tethercat/ui';

export interface WaitingMessageProps {
  message: OutboxMessage;
  client: SyncClient;
}

/** 아직 대화에 나타나지 않은 내 메시지입니다. */
export function WaitingMessage({ message, client }: WaitingMessageProps) {
  const { id, text, status, error } = message;
  const delivery = {
    queued: { status: 'queued', text: '연결되면 보냅니다' },
    sending: { status: 'sending', text: '보내는 중' },
    sent: { status: 'sending', text: '보내는 중' },
    failed: {
      status: 'failed',
      text: error?.message ?? '보내지 못했습니다',
      retry: { label: '다시 보내기', onRetry: () => void client.outbox.retry(id) },
    },
  } as const;
  return (
    <MessageGroup from="user" label="내가 보냄">
      <MessageBubble from="user" delivery={delivery[status]}>
        {text}
      </MessageBubble>
    </MessageGroup>
  );
}
