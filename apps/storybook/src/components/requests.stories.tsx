import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ApprovalCard,
  QuestionCard,
  SecretInputCard,
  type ApprovalRisk,
  type ApprovalState,
  type SecretFieldItem,
  type SecretInputState,
} from '@tethercat/ui';
import { useState } from 'react';
import { expect, fireEvent, fn, userEvent, within } from 'storybook/test';
import { questionLabels, secretLabels } from '../labels.js';
import { Page, Specimen } from '../layout.js';

const onAllow = fn();
const onDeny = fn();
const onAnswer = fn();
const onAllowEdits = fn();

const meta = {
  title: '에이전트/요청',
  beforeEach: () => {
    for (const mock of [onAllow, onDeny, onAnswer, onAllowEdits]) mock.mockClear();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const column = 'flex-col flex-nowrap items-stretch';

const risks: [ApprovalRisk, string, string, string][] = [
  ['send', '메일 보내기', '회의록 요약을 보낼까요?', '보내기'],
  ['payment', '결제', '기차표를 결제할까요?', '결제하기'],
  ['delete', '삭제', '중복 사진 3장을 지울까요?', '지우기'],
  ['publish', '게시', '블로그 글을 공개할까요?', '공개하기'],
  ['edit', '파일 수정', '여행기.md를 고칠까요?', '고치기'],
  ['command', '명령 실행', '명령을 실행할까요?', '실행하기'],
  ['interact', '버튼 누르기', '“저장” 버튼을 누를까요?', '누르기'],
  ['personal', '내 정보 사용', '이 사이트에 내 정보를 입력할까요?', '허용하기'],
  ['schedule', '예약', '이 내용으로 예약할까요?', '예약하기'],
  ['unknown', '확인이 필요한 작업', '계속해도 될까요?', '계속하기'],
];

export const ApprovalRisks: Story = {
  name: 'ApprovalCard: 위험 종류',
  render: () => (
    <Page className="gap-3">
      {risks.map(([risk, riskLabel, title, allow]) => (
        <ApprovalCard
          key={risk}
          risk={risk}
          riskLabel={riskLabel}
          title={title}
          state="pending"
          statusText="9분 안에 답해 주세요"
          labels={{ allow, deny: '거절' }}
          onAllow={onAllow}
          onDeny={onDeny}
          {...(risk === 'send' && {
            facts: [
              { label: '받는 사람', value: 'team@example.com', emphasis: true },
              { label: '제목', value: '12월 4주 회의 요약' },
            ],
            body: '안녕하세요.\n이번 주에 결정된 일을 정리해 보냅니다.\n\n1. 새 일정은 1월 5일에 시작합니다.',
          })}
          {...(risk === 'payment' && {
            facts: [
              { label: '금액', value: '59,800원', emphasis: true },
              { label: '받는 곳', value: '기차 예매 사이트' },
            ],
          })}
          {...(risk === 'edit' && {
            actions: [{ label: '이번 작업 동안 이 폴더의 편집 허용', onSelect: onAllowEdits }],
          })}
          {...(risk === 'publish' && {
            actions: [
              {
                label: '이번 작업 동안 blog.example.com에서 게시는 묻지 않기',
                allows: true,
                onSelect: onAllow,
              },
            ],
          })}
          {...(risk === 'command' && {
            facts: [
              { label: '확인이 필요한 이유', value: '파일이나 기록을 지워요' },
              { label: '위치', value: 'D:\\문서' },
            ],
            body: 'Remove-Item -Path .\\임시 -Recurse -Confirm:$false',
          })}
        />
      ))}
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '보내기' }));
    await expect(onAllow).toHaveBeenCalledOnce();
    const [deny] = canvas.getAllByRole('button', { name: '거절' });
    if (!deny) throw new Error('거절 버튼을 찾지 못했습니다.');
    await userEvent.click(deny);
    await expect(onDeny).toHaveBeenCalledOnce();
    await userEvent.click(canvas.getByRole('button', { name: /편집 허용/ }));
    await expect(onAllowEdits).toHaveBeenCalledOnce();
  },
};

const approvalStates: [ApprovalState, string][] = [
  ['checking', '아직 유효한지 확인하는 중'],
  ['allowing', '승인을 보내는 중'],
  ['denying', '거절을 보내는 중'],
  ['allowed', '승인했습니다 · 오후 2:14'],
  ['denied', '거절했습니다 · 오후 2:14'],
  ['cancelled', '작업이 중단되어 취소됐습니다'],
  ['expired', '시간이 지나 만료됐습니다'],
];

export const ApprovalStates: Story = {
  name: 'ApprovalCard: 상태',
  render: () => (
    <Page className="gap-3">
      {approvalStates.map(([state, statusText]) => (
        <ApprovalCard
          key={state}
          risk="send"
          riskLabel="메일 보내기"
          title="회의록 요약을 보낼까요?"
          facts={[{ label: '받는 사람', value: 'team@example.com', emphasis: true }]}
          state={state}
          statusText={statusText}
          labels={{ allow: '보내기', deny: '거절' }}
          onAllow={onAllow}
          onDeny={onDeny}
          actions={[{ label: '거절하고 지시하기', onSelect: onDeny }]}
        />
      ))}
    </Page>
  ),
  play: async ({ canvasElement }) => {
    // 확인 중이거나 응답을 보내는 중에는 어떤 버튼을 눌러도 다시 응답하지 않습니다.
    for (const button of within(canvasElement).getAllByRole('button')) {
      void fireEvent.click(button);
    }
    await expect(onAllow).not.toHaveBeenCalled();
    await expect(onDeny).not.toHaveBeenCalled();
  },
};

const questions = [
  {
    id: 'format',
    text: '어떤 형식으로 만들까요?',
    multiSelect: false,
    allowText: true,
    options: [{ label: 'PDF', description: '인쇄하기 좋습니다' }, { label: '워드 문서' }],
  },
  {
    id: 'parts',
    text: '무엇을 넣을까요?',
    multiSelect: true,
    allowText: false,
    options: [{ label: '결정된 일' }, { label: '할 일' }, { label: '참석자' }],
  },
];

export const Questions: Story = {
  name: 'QuestionCard',
  render: () => (
    <Page>
      <Specimen name="하나 선택, 여러 개 선택, 직접 입력" className={column}>
        <QuestionCard
          eyebrow="질문"
          title="두 가지만 알려 주세요"
          questions={questions}
          state="pending"
          statusText="답할 때까지 작업이 멈춰 있습니다"
          labels={questionLabels}
          onSubmit={onAnswer}
        />
      </Specimen>
      <Specimen name="직접 입력만, 확인 중" className={column}>
        <QuestionCard
          eyebrow="질문"
          title="파일 이름이 필요합니다"
          questions={[
            { id: 'name', text: '파일 이름', multiSelect: false, allowText: true, options: [] },
          ]}
          state="checking"
          statusText="아직 유효한지 확인하는 중"
          labels={questionLabels}
          onSubmit={onAnswer}
        />
      </Specimen>
      <Specimen name="답함, 만료" className={column}>
        <QuestionCard
          eyebrow="질문"
          title="두 가지만 알려 주세요"
          questions={questions}
          state="answered"
          answers={{ format: ['PDF'], parts: ['결정된 일', '할 일'] }}
          statusText="답했습니다 · 오후 2:14"
          labels={questionLabels}
          onSubmit={onAnswer}
        />
        <QuestionCard
          eyebrow="질문"
          title="두 가지만 알려 주세요"
          questions={questions}
          state="expired"
          statusText="시간이 지나 만료됐습니다"
          labels={questionLabels}
          onSubmit={onAnswer}
        />
      </Specimen>
    </Page>
  ),
};

export const QuestionAnswer: Story = {
  name: 'QuestionCard 답하기',
  render: () => (
    <Page>
      <QuestionCard
        eyebrow="질문"
        title="두 가지만 알려 주세요"
        questions={questions}
        state="pending"
        statusText="답할 때까지 작업이 멈춰 있습니다"
        labels={questionLabels}
        onSubmit={onAnswer}
      />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const submit = canvas.getByRole('button', { name: '답하기' });
    await userEvent.click(canvas.getByRole('radio', { name: 'PDF' }));
    await expect(submit).toBeDisabled();
    await userEvent.click(canvas.getByRole('checkbox', { name: '할 일' }));
    await userEvent.click(canvas.getByRole('checkbox', { name: '결정된 일' }));
    // 직접 쓰면 고른 항목이 풀립니다.
    await userEvent.type(canvas.getByRole('textbox'), '한글 문서');
    await expect(canvas.getByRole('radio', { name: 'PDF' })).not.toBeChecked();
    await userEvent.click(submit);
    await expect(onAnswer).toHaveBeenCalledWith({
      format: ['한글 문서'],
      parts: ['결정된 일', '할 일'],
    });
  },
};

const loginFields: SecretFieldItem[] = [
  { name: 'email', label: '이메일', kind: 'text' },
  { name: 'password', label: '비밀번호', kind: 'password' },
];
const otpFields: SecretFieldItem[] = [{ name: 'otp', label: '인증번호', kind: 'otp' }];

const secretStates: [SecretInputState, string, SecretFieldItem[]][] = [
  ['pending', 'PC로만 암호화해 보내고 저장하지 않습니다', loginFields],
  ['pending', '3분 안에 입력해 주세요', otpFields],
  ['checking', '아직 유효한지 확인하는 중', otpFields],
  ['submitting', 'PC로 보내는 중', otpFields],
  ['submitted', '입력했습니다 · 오후 2:14', loginFields],
  ['cancelled', '취소했습니다', loginFields],
  ['expired', '시간이 지나 만료됐습니다', loginFields],
];

// 값이 스토리 기록에 남지 않도록 `fn()` 대신 아무것도 기록하지 않는 함수를 씁니다.
const ignore = () => undefined;

export const Secrets: Story = {
  name: 'SecretInputCard',
  render: () => (
    <Page className="gap-3">
      {secretStates.map(([state, statusText, fields]) => (
        <SecretInputCard
          key={`${state}-${statusText}`}
          eyebrow="로그인 정보"
          host="library.example"
          reason="회원증을 신청하려면 로그인해야 합니다."
          fields={fields}
          state={state}
          statusText={statusText}
          labels={secretLabels}
          onSubmit={ignore}
          onCancel={fn()}
        />
      ))}
    </Page>
  ),
};

function SecretFlow({ onValues }: { onValues: (values: Record<string, string>) => void }) {
  const [state, setState] = useState<SecretInputState>('pending');
  return (
    <SecretInputCard
      eyebrow="로그인 정보"
      host="library.example"
      reason="회원증을 신청하려면 로그인해야 합니다."
      fields={[...loginFields, ...otpFields]}
      state={state}
      statusText={state === 'pending' ? '3분 안에 입력해 주세요' : 'PC로 보내는 중'}
      labels={secretLabels}
      onSubmit={(values) => {
        onValues(values);
        setState('submitting');
      }}
      onCancel={fn()}
    />
  );
}

let received: Record<string, string> = {};

/** `userEvent.type`은 입력한 글을 스토리 기록에 남기므로 값을 직접 넣습니다. */
function enter(input: HTMLElement, value: string) {
  if (!(input instanceof HTMLInputElement)) throw new Error('입력란이 아닙니다.');
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
}

export const SecretsLeaveNoTrace: Story = {
  name: 'SecretInputCard는 값을 남기지 않음',
  render: () => (
    <Page>
      <SecretFlow
        onValues={(values) => {
          received = values;
        }}
      />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const samples = { email: 'sample-user-71', password: 'sample-pass-82', otp: '930417' };
    const written: string[] = [];
    const methods = ['log', 'info', 'warn', 'error', 'debug'] as const;
    const originals = methods.map((method) => console[method]);
    for (const method of methods) {
      console[method] = (...parts: unknown[]) => written.push(parts.map(String).join(' '));
    }
    const leaks = () => {
      const places = [
        document.documentElement.outerHTML,
        location.href,
        JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]),
        ...written,
      ].join('\n');
      return Object.entries(samples)
        .filter(([, value]) => places.includes(value))
        .map(([name]) => name);
    };
    try {
      received = {};
      const password = canvas.getByLabelText('비밀번호');
      enter(canvas.getByLabelText('이메일'), samples.email);
      enter(password, samples.password);
      await userEvent.click(canvas.getByRole('button', { name: '입력하기' }));
      // 빠진 값이 있으면 보내지 않고 알려 줍니다.
      await expect(canvas.getByLabelText('인증번호')).toBeInvalid();
      await expect(Object.keys(received)).toEqual([]);
      await userEvent.click(canvas.getByRole('button', { name: '비밀번호 보기' }));
      await expect(password).toHaveAttribute('type', 'text');
      enter(canvas.getByLabelText('인증번호'), samples.otp);
      await expect(leaks()).toEqual([]);
      await userEvent.click(canvas.getByRole('button', { name: '입력하기' }));
      await expect(Object.keys(received)).toEqual(['email', 'password', 'otp']);
      await expect(received['password'] === samples.password).toBe(true);
      const inputs = [...canvasElement.querySelectorAll('input')];
      await expect(inputs.every((input) => input.value === '')).toBe(true);
      await expect(canvas.getByLabelText('비밀번호')).toHaveAttribute('type', 'password');
      await expect(leaks()).toEqual([]);
    } finally {
      received = {};
      methods.forEach((method, index) => {
        const original = originals[index];
        if (original) console[method] = original;
      });
    }
  },
};
