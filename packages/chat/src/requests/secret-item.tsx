import { tr } from '@tethercat/i18n';
import type { TimelineItem } from '@tethercat/protocol';
import { SecretInputCard, type SecretInputState } from '@tethercat/ui';
import { useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { formatTime, secretLabels } from '../labels.js';

type RequestItem = Extract<TimelineItem, { kind: 'request' }>;

export interface SecretItemProps extends Pick<RequestItem, 'outcome'> {
  request: Extract<RequestItem['request'], { type: 'secret.requested' }>;
  isOnline: boolean;
}

const statusTexts: Record<Exclude<SecretInputState, 'pending' | 'checking'>, string> = {
  submitting: tr('값을 전하고 있어요', 'Sending the values'),
  submitted: tr('입력했어요. 값은 저장하지 않았어요', 'Entered. The values weren’t saved'),
  cancelled: tr('입력하지 않고 넘어갔어요', 'Skipped without entering anything'),
  expired: tr('입력할 시간이 지났어요', 'The time to enter has passed'),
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
    sendText(
      tr(
        '로그인은 PC에서 직접 할게요. 작업하는 브라우저 창에서 로그인할 수 있게 기다려 주세요.',
        'I’ll sign in on the PC myself. Please wait so I can sign in using the browser window you’re working in.',
      ),
    );
    respond(client.cancelSecrets(requestId));
  };
  return (
    <SecretInputCard
      eyebrow={tr('이 사이트에 로그인할까요?', 'Sign in to this site?')}
      host={host}
      reason={reason}
      fields={fields}
      state={state}
      statusText={
        state === 'checking'
          ? texts.inputLater
          : state === 'pending' && !canInput
            ? tr(
                `${formatTime(expiresAt)}까지 고를 수 있어요`,
                `Choose by ${formatTime(expiresAt)}`,
              )
            : state === 'pending'
              ? tr(
                  `${formatTime(expiresAt)}까지 입력할 수 있어요. 값은 저장하지 않아요`,
                  `Enter by ${formatTime(expiresAt)}. The values aren’t saved`,
                )
              : statusTexts[state]
      }
      labels={secretLabels}
      {...(!canInput && {
        elsewhere: {
          text: tr(
            '이 폰에서는 로그인 값을 입력하지 않게 되어 있어요. PC의 브라우저 창에서 직접 로그인해 주세요. 설정에서 바꿀 수 있어요.',
            'This phone is set not to enter sign-in details. Sign in using the browser window on your PC. You can change this in Settings.',
          ),
          label: tr('PC에서 로그인', 'Sign in on PC'),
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
