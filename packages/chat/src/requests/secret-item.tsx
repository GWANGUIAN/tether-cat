import type { TimelineItem } from '@tethercat/protocol';
import { SecretInputCard, type SecretInputState } from '@tethercat/ui';
import { useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { formatTime, secretLabels } from '../labels.js';
import { t } from '../messages/index.js';

type RequestItem = Extract<TimelineItem, { kind: 'request' }>;

export interface SecretItemProps extends Pick<RequestItem, 'outcome'> {
  request: Extract<RequestItem['request'], { type: 'secret.requested' }>;
  isOnline: boolean;
}

const statusTexts: Record<Exclude<SecretInputState, 'pending' | 'checking'>, string> = {
  submitting: t('requests.sending-values'),
  submitted: t('requests.entered-values-werent-saved'),
  cancelled: t('requests.skipped-without-entering-anything'),
  expired: t('requests.time-to-enter-has-passed'),
};

/** 로그인 값을 PC로 바로 보냅니다. 폰의 미전송함이나 저장소에 넣지 않습니다. */
export function SecretItem({ request, outcome, isOnline }: SecretItemProps) {
  const { client, report, sendText, canEnterSecrets: canInput, texts } = useChatActions();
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
  /** 에이전트가 읽을 글을 먼저 남기고 요청을 닫아, 닫힌 뒤 PC에서 기다리는 도구로 이어지게 합니다. */
  const loginOnPc = () => {
    sendText(t('requests.ill-sign-in-on-pc'));
    respond(client.cancelSecrets(requestId));
  };
  return (
    <SecretInputCard
      eyebrow={t('requests.sign-in-to-this-site')}
      host={host}
      reason={reason}
      fields={fields}
      state={state}
      statusText={
        state === 'checking'
          ? texts.inputLater
          : state === 'pending' && !canInput
            ? t('requests.choose-by-time', { time: formatTime(expiresAt) })
            : state === 'pending'
              ? t('requests.enter-by-time-values-arent', { time: formatTime(expiresAt) })
              : statusTexts[state]
      }
      labels={secretLabels}
      {...(!canInput && {
        elsewhere: {
          text: t('requests.this-phone-is-set'),
          label: t('requests.sign-in-on-pc'),
          onSelect: loginOnPc,
        },
      })}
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
