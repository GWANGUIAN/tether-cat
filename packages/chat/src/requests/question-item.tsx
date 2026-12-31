import type { TimelineItem } from '@tethercat/protocol';
import { QuestionCard, type QuestionState } from '@tethercat/ui';
import { useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { formatTime, questionLabels } from '../labels.js';
import { t } from '../messages/index.js';

type RequestItem = Extract<TimelineItem, { kind: 'request' }>;
export type QuestionRequest = Extract<RequestItem['request'], { type: 'question.requested' }>;

export interface QuestionItemProps extends Pick<RequestItem, 'outcome' | 'answers'> {
  request: QuestionRequest;
  isOnline: boolean;
}

const statusTexts: Record<Exclude<QuestionState, 'pending' | 'checking'>, string> = {
  submitting: t('requests.sending-your-answer'),
  answered: t('requests.answered'),
  cancelled: t('requests.skipped-without-answer'),
  expired: t('requests.time-to-answer-has-passed'),
};

/** 답하면 기다리던 작업이 그 자리에서 이어집니다. */
export function QuestionItem({ request, outcome, answers, isOnline }: QuestionItemProps) {
  const { client, report, texts } = useChatActions();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { questions, requestId, expiresAt } = request;
  const state = questionState(outcome, isOnline, isSubmitting);
  return (
    <QuestionCard
      eyebrow={t('requests.question')}
      title={
        questions.length === 1
          ? t('requests.i-need-one-thing')
          : t('requests.i-need-count-things', { count: questions.length })
      }
      questions={questions}
      state={state}
      statusText={
        state === 'checking'
          ? texts.answerLater
          : state !== 'pending'
            ? statusTexts[state]
            : expiresAt === undefined
              ? t('requests.waiting-for-your-answer')
              : t('requests.you-can-answer-until-time', { time: formatTime(expiresAt) })
      }
      labels={questionLabels}
      answers={answers}
      onSubmit={(submitted) => {
        setIsSubmitting(true);
        // 받아들여지면 결과 이벤트가 올 때까지 그대로 둡니다.
        client.answerQuestion(requestId, submitted).catch((error: unknown) => {
          setIsSubmitting(false);
          report(error);
        });
      }}
    />
  );
}

function questionState(
  outcome: RequestItem['outcome'],
  isOnline: boolean,
  isSubmitting: boolean,
): QuestionState {
  // 연결이 끊긴 동안 PC에서 이미 끝났을 수 있습니다.
  if (outcome === undefined)
    return !isOnline ? 'checking' : isSubmitting ? 'submitting' : 'pending';
  return outcome === 'answered' || outcome === 'expired' ? outcome : 'cancelled';
}
