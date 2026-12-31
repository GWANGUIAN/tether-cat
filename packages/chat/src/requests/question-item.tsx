import { tr } from '@tethercat/i18n';
import type { TimelineItem } from '@tethercat/protocol';
import { QuestionCard, type QuestionState } from '@tethercat/ui';
import { useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { formatTime, questionLabels } from '../labels.js';

type RequestItem = Extract<TimelineItem, { kind: 'request' }>;
export type QuestionRequest = Extract<RequestItem['request'], { type: 'question.requested' }>;

export interface QuestionItemProps extends Pick<RequestItem, 'outcome' | 'answers'> {
  request: QuestionRequest;
  isOnline: boolean;
}

const statusTexts: Record<Exclude<QuestionState, 'pending' | 'checking'>, string> = {
  submitting: tr('답을 전하고 있어요', 'Sending your answer'),
  answered: tr('답했어요', 'Answered'),
  cancelled: tr('답하지 않고 넘어갔어요', 'Skipped without an answer'),
  expired: tr('답할 시간이 지났어요', 'The time to answer has passed'),
};

/** 답하면 기다리던 작업이 그 자리에서 이어집니다. */
export function QuestionItem({ request, outcome, answers, isOnline }: QuestionItemProps) {
  const { client, report, texts } = useChatActions();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { questions, requestId, expiresAt } = request;
  const state = questionState(outcome, isOnline, isSubmitting);
  return (
    <QuestionCard
      eyebrow={tr('질문', 'Question')}
      title={
        questions.length === 1
          ? tr('하나만 알려 주세요', 'I need one thing from you')
          : tr(
              `${questions.length}가지를 알려 주세요`,
              `I need ${questions.length} things from you`,
            )
      }
      questions={questions}
      state={state}
      statusText={
        state === 'checking'
          ? texts.answerLater
          : state !== 'pending'
            ? statusTexts[state]
            : expiresAt === undefined
              ? tr('답을 기다리고 있어요', 'Waiting for your answer')
              : tr(
                  `${formatTime(expiresAt)}까지 답할 수 있어요`,
                  `You can answer until ${formatTime(expiresAt)}`,
                )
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
