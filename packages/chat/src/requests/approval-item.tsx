import type { TimelineItem } from '@tethercat/protocol';
import { ApprovalCard, type ApprovalState } from '@tethercat/ui';
import { useState } from 'react';
import type { ApprovalAnswer } from '@tethercat/client';
import { FileDiff } from '../changes/file-diff.js';
import { useChatActions } from '../chat-actions.js';
import { formatTime } from '../labels.js';
import { t } from '../messages/index.js';

type RequestItem = Extract<TimelineItem, { kind: 'request' }>;
type ApprovalRequest = Extract<RequestItem['request'], { type: 'approval.requested' }>;

export interface ApprovalItemProps {
  item: RequestItem;
  request: ApprovalRequest;
  /** 여러 요청 중 지금 답할 차례입니다. */
  isNext: boolean;
  isOnline: boolean;
}

const risks: Record<ApprovalRequest['risk'], { label: string; allow: string }> = {
  edit: { label: t('requests.edit-file'), allow: t('requests.edit') },
  command: { label: t('requests.run-command'), allow: t('requests.run') },
  send: { label: t('requests.send'), allow: t('requests.send') },
  payment: { label: t('requests.payment'), allow: t('requests.pay') },
  delete: { label: t('requests.delete'), allow: t('requests.delete-button') },
  publish: { label: t('requests.post'), allow: t('requests.post-button') },
  personal: { label: t('requests.use-my-info'), allow: t('requests.allow') },
  change: {
    label: t('requests.change-in-connected-service'),
    allow: t('requests.change'),
  },
  schedule: { label: t('requests.schedule'), allow: t('requests.save-schedule') },
  unknown: { label: t('requests.needs-your-approval'), allow: t('requests.run') },
};

/** 허용하기 전에는 PC에서 실행되지 않습니다. */
export function ApprovalItem({ item, request, isNext, isOnline }: ApprovalItemProps) {
  const { client, report, copy, texts, NoteInput, ApprovalFrame } = useChatActions();
  const [submitting, setSubmitting] = useState<ApprovalAnswer['decision']>();
  const [isWriting, setIsWriting] = useState(false);
  const { requestId, risk, title, preview, expiresAt, canAllowEdits, canAllowSite } = request;
  const state = approvalState(item.outcome, isOnline && isNext, submitting);

  const respond = (answer: ApprovalAnswer) => {
    setSubmitting(answer.decision);
    // 받아들여지면 결과 이벤트가 올 때까지 그대로 둡니다.
    client.respondToApproval(requestId, answer).catch((error: unknown) => {
      setSubmitting(undefined);
      report(error);
    });
  };

  const card = (
    <ApprovalCard
      risk={risk}
      riskLabel={risks[risk].label}
      title={title}
      facts={preview.facts}
      body={preview.body}
      state={state}
      statusText={
        state === 'checking' && isOnline
          ? t('requests.answer-request-above-first')
          : state === 'checking'
            ? texts.answerLater
            : statusText(state, item, expiresAt)
      }
      labels={{
        allow: preview.diff?.change === 'added' ? t('requests.create') : risks[risk].allow,
        deny: t('requests.deny'),
      }}
      copy={copy}
      onAllow={() => respond({ decision: 'allow' })}
      onDeny={() => respond({ decision: 'deny' })}
      actions={[
        ...(canAllowEdits
          ? [
              {
                label: t('requests.allow-edits-in-this-folder'),
                allows: true,
                onSelect: () => respond({ decision: 'allow', allowEdits: true }),
              },
            ]
          : []),
        ...(canAllowSite
          ? [
              {
                label: t('requests.allow-and-stop-asking'),
                allows: true,
                onSelect: () => respond({ decision: 'allow', allowSite: true }),
              },
            ]
          : []),
        {
          label: t('requests.deny-and-give-instructions'),
          onSelect: () => setIsWriting(true),
        },
      ]}
    >
      {preview.diff && <FileDiff diff={preview.diff} />}
    </ApprovalCard>
  );

  return (
    <>
      {ApprovalFrame ? <ApprovalFrame isPending={state === 'pending'}>{card}</ApprovalFrame> : card}
      <NoteInput
        isOpen={isWriting && state === 'pending'}
        onClose={() => setIsWriting(false)}
        onSubmit={(note) => {
          setIsWriting(false);
          respond({ decision: 'deny', note });
        }}
      />
    </>
  );
}

function approvalState(
  outcome: RequestItem['outcome'],
  canAnswer: boolean,
  submitting: ApprovalAnswer['decision'] | undefined,
): ApprovalState {
  // 연결이 끊긴 동안 PC에서 이미 끝났을 수 있습니다.
  if (outcome === undefined) {
    if (!canAnswer) return 'checking';
    if (submitting === undefined) return 'pending';
    return submitting === 'allow' ? 'allowing' : 'denying';
  }
  return outcome === 'allowed' || outcome === 'denied' || outcome === 'expired'
    ? outcome
    : 'cancelled';
}

function statusText(
  state: Exclude<ApprovalState, 'checking'>,
  { note, allowedEdits, allowedSite }: RequestItem,
  expiresAt: number,
): string {
  switch (state) {
    case 'pending':
      return t('requests.answer-by-time', { time: formatTime(expiresAt) });
    case 'allowing':
    case 'denying':
      return t('requests.sending-your-answer');
    case 'allowed':
      if (allowedSite) return t('requests.allowed-and-this-site-wont');
      return allowedEdits ? t('requests.edits-allowed-for-this-task') : t('requests.allowed');
    case 'denied':
      return note === undefined
        ? t('requests.denied')
        : t('requests.denied-with-instructions-note', { note });
    case 'expired':
      return t('requests.not-run-because-time-ran');
    case 'cancelled':
      return t('requests.not-run-because-task-stopped');
  }
}
