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
  submitting: '답을 전하고 있어요',
  answered: '답했어요',
  cancelled: '답하지 않고 넘어갔어요',
  expired: '답할 시간이 지났어요',
};

/** 답하면 기다리던 작업이 그 자리에서 이어집니다. */
export function QuestionItem({ request, outcome, answers, isOnline }: QuestionItemProps) {
  const { client, report, texts } = useChatActions();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { questions, requestId, expiresAt } = request;
  const state = questionState(outcome, isOnline, isSubmitting);
  return (
    <QuestionCard
      eyebrow="질문"
      title={
        questions.length === 1 ? '하나만 알려 주세요' : `${questions.length}가지를 알려 주세요`
      }
      questions={questions}
      state={state}
      statusText={
        state === 'checking'
          ? texts.answerLater
          : state !== 'pending'
            ? statusTexts[state]
            : expiresAt === undefined
              ? '답을 기다리고 있어요'
              : `${formatTime(expiresAt)}까지 답할 수 있어요`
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
