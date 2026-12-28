import type { TimelineItem } from '@tethercat/protocol';
import { SecretInputCard, type SecretInputState } from '@tethercat/ui';
import { useState } from 'react';
import { useChatActions } from './chat-actions.js';
import { formatTime, secretLabels } from './labels.js';

type RequestItem = Extract<TimelineItem, { kind: 'request' }>;

export interface SecretItemProps extends Pick<RequestItem, 'outcome'> {
  request: Extract<RequestItem['request'], { type: 'secret.requested' }>;
  isOnline: boolean;
}

const statusTexts: Record<Exclude<SecretInputState, 'pending'>, string> = {
  checking: 'PC와 연결되면 입력할 수 있어요',
  submitting: '값을 전하고 있어요',
  submitted: '입력했어요. 값은 저장하지 않았어요',
  cancelled: '입력하지 않고 넘어갔어요',
  expired: '입력할 시간이 지났어요',
};

/** 로그인 값을 PC로 바로 보냅니다. 폰의 미전송함이나 저장소에 넣지 않습니다. */
export function SecretItem({ request, outcome, isOnline }: SecretItemProps) {
  const { client, report } = useChatActions();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { requestId, host, reason, fields, expiresAt } = request;
  const state = secretState(outcome, isOnline, isSubmitting);
  const respond = (sending: Promise<void>) => {
    setIsSubmitting(true);
    // 받아들여지면 결과 이벤트가 올 때까지 그대로 둡니다.
    sending.catch((error: unknown) => {
      setIsSubmitting(false);
      report(error);
    });
  };
  return (
    <SecretInputCard
      eyebrow="이 사이트에 로그인할까요?"
      host={host}
      reason={reason}
      fields={fields}
      state={state}
      statusText={
        state === 'pending'
          ? `${formatTime(expiresAt)}까지 입력할 수 있어요. 값은 저장하지 않아요`
          : statusTexts[state]
      }
      labels={secretLabels}
      onSubmit={(values) => respond(client.submitSecrets(requestId, values))}
      onCancel={() => respond(client.cancelSecrets(requestId))}
    />
  );
}

function secretState(
  outcome: RequestItem['outcome'],
  isOnline: boolean,
  isSubmitting: boolean,
): SecretInputState {
  if (outcome === undefined) {
    return !isOnline ? 'checking' : isSubmitting ? 'submitting' : 'pending';
  }
  return outcome === 'submitted' || outcome === 'expired' ? outcome : 'cancelled';
}
