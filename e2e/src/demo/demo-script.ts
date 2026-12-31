import { randomUUID } from 'node:crypto';
import type { FakeScript } from '@tethercat/core/testing';
import type { AgentEvent } from '@tethercat/core';
import { tr } from '@tethercat/protocol';

/** 랜딩 페이지와 README에 쓰는 시연용 대화입니다. 실제 사람, 회사, 주소를 넣지 않습니다. */
export const demo = {
  folder: tr('영수증', 'Receipts'),
  title: tr('12월 경비 정리', 'December expenses'),
  request: tr(
    '12월 영수증을 정리해서 경비표로 만들고, 회계 담당자에게 메일로 보내 줘',
    'Turn my December receipts into an expense sheet and email it to accounting',
  ),
  file: tr('12월-경비표.xlsx', 'december-expenses.xlsx'),
  approval: tr('메일을 보낼까요?', 'Send this email?'),
  total: tr('384,200원', '$384.20'),
  last: tr('겹치는 영수증 2장은 빼고 계산했어요.', 'I left out 2 duplicate receipts.'),
};

type StepKind = Extract<AgentEvent, { type: 'step.started' }>['kind'];

const steps: { kind: StepKind; label: string; ms: number }[] = [
  {
    kind: 'file',
    label: tr('영수증 폴더에서 파일 24개 확인', 'Check 24 files in Receipts'),
    ms: 900,
  },
  { kind: 'file', label: tr('날짜와 금액 읽기', 'Read dates and amounts'), ms: 1500 },
  { kind: 'file', label: tr('겹치는 영수증 2장 빼기', 'Remove 2 duplicate receipts'), ms: 1000 },
  { kind: 'command', label: tr('항목별로 합계 계산', 'Add up each category'), ms: 1000 },
  { kind: 'file', label: tr('12월-경비표.xlsx 만들기', 'Create december-expenses.xlsx'), ms: 1200 },
];

/** 지시 → 진행 → 승인 → 결과를 사람이 읽을 수 있는 속도로 보여 줍니다. */
export const expenseScript: FakeScript = async (turn) => {
  const { signal, request } = turn;
  const plan = (done: number) =>
    turn.emit({
      type: 'plan',
      items: [
        tr('영수증 읽기', 'Read receipts'),
        tr('경비표 만들기', 'Build the expense sheet'),
        tr('메일 보내기', 'Send the email'),
      ].map((text, index) => ({
        text,
        status: index < done ? 'completed' : index === done ? 'in_progress' : 'pending',
      })),
    });
  turn.emit({ type: 'title', title: demo.title });
  await turn.sleep(700);
  await turn.say(tr('영수증 폴더를 먼저 살펴볼게요.', 'I’ll start with the Receipts folder.'));
  plan(0);
  for (const [index, { kind, label, ms }] of steps.entries()) {
    const stepId = randomUUID();
    turn.emit({ type: 'step.started', stepId, kind, label });
    await turn.sleep(ms);
    turn.emit({ type: 'step.finished', stepId, status: 'done' });
    if (index === 2) plan(1);
  }
  plan(2);
  await turn.say(
    tr(
      '경비표를 다 만들었어요. 보내기 전에 확인해 주세요.',
      'The expense sheet is ready. Please check the email before I send it.',
    ),
  );
  const { outcome } = await request.authorize({
    risk: 'send',
    title: demo.approval,
    preview: () => ({
      facts: [
        { label: tr('받는 사람', 'To'), value: 'accounting@example.com' },
        { label: tr('제목', 'Subject'), value: tr('12월 경비표입니다', 'December expenses') },
        { label: tr('첨부', 'Attachment'), value: demo.file },
      ],
      body: tr(
        '안녕하세요. 12월 경비표를 보내 드립니다.\n영수증 22장, 합계 384,200원입니다.',
        'Hello, here are my December expenses.\n22 receipts, $384.20 in total.',
      ),
    }),
    signal,
  });
  if (outcome !== 'allowed') {
    await turn.say(
      tr(
        '보내지 않았어요. 경비표는 폴더에 있어요.',
        'I didn’t send it. The expense sheet is in your folder.',
      ),
    );
    return;
  }
  const stepId = randomUUID();
  turn.emit({
    type: 'step.started',
    stepId,
    kind: 'connector',
    label: tr('메일 보내기', 'Send the email'),
  });
  await turn.sleep(900);
  turn.emit({ type: 'step.finished', stepId, status: 'done' });
  plan(3);
  await turn.useTool('present', {
    card: {
      kind: 'report',
      status: 'success',
      title: tr('경비표를 만들어 메일로 보냈어요', 'Expense sheet created and emailed'),
      sections: [
        {
          facts: [
            { label: tr('합계', 'Total'), value: demo.total, emphasis: true },
            { label: tr('영수증', 'Receipts'), value: tr('22장', '22') },
            { label: tr('식비', 'Food'), value: tr('186,500원', '$186.50') },
            { label: tr('교통비', 'Transport'), value: tr('97,700원', '$97.70') },
            { label: tr('사무용품', 'Office supplies'), value: tr('100,000원', '$100.00') },
          ],
        },
      ],
    },
  });
  await turn.useTool('present', { card: { kind: 'files', paths: [demo.file] } });
  await turn.say(demo.last);
};
