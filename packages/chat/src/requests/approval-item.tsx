import { tr } from '@tethercat/i18n';
import type { TimelineItem } from '@tethercat/protocol';
import { ApprovalCard, type ApprovalState } from '@tethercat/ui';
import { useState } from 'react';
import type { ApprovalAnswer } from '@tethercat/client';
import { FileDiff } from '../changes/file-diff.js';
import { useChatActions } from '../chat-actions.js';
import { formatTime } from '../labels.js';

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
  edit: { label: tr('파일 수정', 'Edit file'), allow: tr('고치기', 'Edit') },
  command: { label: tr('명령 실행', 'Run command'), allow: tr('실행하기', 'Run') },
  send: { label: tr('보내기', 'Send'), allow: tr('보내기', 'Send') },
  payment: { label: tr('결제', 'Payment'), allow: tr('결제하기', 'Pay') },
  delete: { label: tr('삭제', 'Delete'), allow: tr('지우기', 'Delete') },
  publish: { label: tr('게시', 'Post'), allow: tr('게시하기', 'Post') },
  personal: { label: tr('내 정보 사용', 'Use my info'), allow: tr('허용하기', 'Allow') },
  change: {
    label: tr('연동 내용 변경', 'Change in a connected service'),
    allow: tr('바꾸기', 'Change'),
  },
  schedule: { label: tr('예약', 'Schedule'), allow: tr('예약하기', 'Save schedule') },
  unknown: { label: tr('확인이 필요한 작업', 'Needs your approval'), allow: tr('실행하기', 'Run') },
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
          ? tr('앞의 요청에 먼저 답해 주세요', 'Answer the request above first')
          : state === 'checking'
            ? texts.answerLater
            : statusText(state, item, expiresAt)
      }
      labels={{
        allow: preview.diff?.change === 'added' ? tr('만들기', 'Create') : risks[risk].allow,
        deny: tr('거절', 'Deny'),
      }}
      copy={copy}
      onAllow={() => respond({ decision: 'allow' })}
      onDeny={() => respond({ decision: 'deny' })}
      actions={[
        ...(canAllowEdits
          ? [
              {
                label: tr(
                  '이번 작업 동안 이 폴더의 편집 허용',
                  'Allow edits in this folder for this task',
                ),
                allows: true,
                onSelect: () => respond({ decision: 'allow', allowEdits: true }),
              },
            ]
          : []),
        ...(canAllowSite
          ? [
              {
                label: tr(
                  '허용하고 다음부터 이 사이트에는 묻지 않기',
                  'Allow and stop asking on this site',
                ),
                allows: true,
                onSelect: () => respond({ decision: 'allow', allowSite: true }),
              },
            ]
          : []),
        {
          label: tr('거절하고 지시하기', 'Deny and give instructions'),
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
      return tr(`${formatTime(expiresAt)}까지 답해 주세요`, `Answer by ${formatTime(expiresAt)}`);
    case 'allowing':
    case 'denying':
      return tr('답을 전하고 있어요', 'Sending your answer');
    case 'allowed':
      if (allowedSite)
        return tr(
          '허용했고, 다음부터 이 사이트에는 묻지 않아요',
          'Allowed, and this site won’t ask again',
        );
      return allowedEdits
        ? tr('이번 작업 동안 편집을 허용했어요', 'Edits allowed for this task')
        : tr('허용했어요', 'Allowed');
    case 'denied':
      return note === undefined
        ? tr('거절했어요', 'Denied')
        : tr(`거절하고 지시했어요: ${note}`, `Denied with instructions: ${note}`);
    case 'expired':
      return tr('답할 시간이 지나 실행하지 않았어요', 'Not run because time ran out');
    case 'cancelled':
      return tr('작업이 멈춰 실행하지 않았어요', 'Not run because the task stopped');
  }
}
