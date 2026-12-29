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
  edit: { label: '파일 수정', allow: '고치기' },
  command: { label: '명령 실행', allow: '실행하기' },
  send: { label: '보내기', allow: '보내기' },
  payment: { label: '결제', allow: '결제하기' },
  delete: { label: '삭제', allow: '지우기' },
  publish: { label: '게시', allow: '게시하기' },
  personal: { label: '내 정보 사용', allow: '허용하기' },
  change: { label: '연동 내용 변경', allow: '바꾸기' },
  schedule: { label: '예약', allow: '예약하기' },
  unknown: { label: '확인이 필요한 작업', allow: '실행하기' },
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
          ? '앞의 요청에 먼저 답해 주세요'
          : state === 'checking'
            ? texts.answerLater
            : statusText(state, item, expiresAt)
      }
      labels={{
        allow: preview.diff?.change === 'added' ? '만들기' : risks[risk].allow,
        deny: '거절',
      }}
      copy={copy}
      onAllow={() => respond({ decision: 'allow' })}
      onDeny={() => respond({ decision: 'deny' })}
      actions={[
        ...(canAllowEdits
          ? [
              {
                label: '이번 작업 동안 이 폴더의 편집 허용',
                allows: true,
                onSelect: () => respond({ decision: 'allow', allowEdits: true }),
              },
            ]
          : []),
        ...(canAllowSite
          ? [
              {
                label: '허용하고 다음부터 이 사이트에는 묻지 않기',
                allows: true,
                onSelect: () => respond({ decision: 'allow', allowSite: true }),
              },
            ]
          : []),
        { label: '거절하고 지시하기', onSelect: () => setIsWriting(true) },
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
      return `${formatTime(expiresAt)}까지 답해 주세요`;
    case 'allowing':
    case 'denying':
      return '답을 전하고 있어요';
    case 'allowed':
      if (allowedSite) return '허용했고, 다음부터 이 사이트에는 묻지 않아요';
      return allowedEdits ? '이번 작업 동안 편집을 허용했어요' : '허용했어요';
    case 'denied':
      return note === undefined ? '거절했어요' : `거절하고 지시했어요: ${note}`;
    case 'expired':
      return '답할 시간이 지나 실행하지 않았어요';
    case 'cancelled':
      return '작업이 멈춰 실행하지 않았어요';
  }
}
