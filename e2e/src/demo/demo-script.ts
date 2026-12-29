import { randomUUID } from 'node:crypto';
import type { FakeScript } from '@tethercat/core/testing';
import type { AgentEvent } from '@tethercat/core';

/** 랜딩 페이지와 README에 쓰는 시연용 대화입니다. 실제 사람, 회사, 주소를 넣지 않습니다. */
export const demo = {
  folder: '영수증',
  title: '12월 경비 정리',
  request: '12월 영수증을 정리해서 경비표로 만들고, 회계 담당자에게 메일로 보내 줘',
  file: '12월-경비표.xlsx',
};

type StepKind = Extract<AgentEvent, { type: 'step.started' }>['kind'];

const steps: { kind: StepKind; label: string; ms: number }[] = [
  { kind: 'file', label: '영수증 폴더에서 파일 24개 확인', ms: 900 },
  { kind: 'file', label: '날짜와 금액 읽기', ms: 1500 },
  { kind: 'file', label: '겹치는 영수증 2장 빼기', ms: 1000 },
  { kind: 'command', label: '항목별로 합계 계산', ms: 1000 },
  { kind: 'file', label: '12월-경비표.xlsx 만들기', ms: 1200 },
];

/** 지시 → 진행 → 승인 → 결과를 사람이 읽을 수 있는 속도로 보여 줍니다. */
export const expenseScript: FakeScript = async (turn) => {
  const { signal, request } = turn;
  const plan = (done: number) =>
    turn.emit({
      type: 'plan',
      items: ['영수증 읽기', '경비표 만들기', '메일 보내기'].map((text, index) => ({
        text,
        status: index < done ? 'completed' : index === done ? 'in_progress' : 'pending',
      })),
    });
  turn.emit({ type: 'title', title: demo.title });
  await turn.sleep(700);
  await turn.say('영수증 폴더를 먼저 살펴볼게요.');
  plan(0);
  for (const [index, { kind, label, ms }] of steps.entries()) {
    const stepId = randomUUID();
    turn.emit({ type: 'step.started', stepId, kind, label });
    await turn.sleep(ms);
    turn.emit({ type: 'step.finished', stepId, status: 'done' });
    if (index === 2) plan(1);
  }
  plan(2);
  await turn.say('경비표를 다 만들었어요. 보내기 전에 확인해 주세요.');
  const { outcome } = await request.authorize({
    risk: 'send',
    title: '메일을 보낼까요?',
    preview: () => ({
      facts: [
        { label: '받는 사람', value: 'accounting@example.com' },
        { label: '제목', value: '12월 경비표입니다' },
        { label: '첨부', value: demo.file },
      ],
      body: '안녕하세요. 12월 경비표를 보내 드립니다.\n영수증 22장, 합계 384,200원입니다.',
    }),
    signal,
  });
  if (outcome !== 'allowed') {
    await turn.say('보내지 않았어요. 경비표는 폴더에 있어요.');
    return;
  }
  const stepId = randomUUID();
  turn.emit({ type: 'step.started', stepId, kind: 'connector', label: '메일 보내기' });
  await turn.sleep(900);
  turn.emit({ type: 'step.finished', stepId, status: 'done' });
  plan(3);
  await turn.useTool('present', {
    card: {
      kind: 'report',
      status: 'success',
      title: '경비표를 만들어 메일로 보냈어요',
      sections: [
        {
          facts: [
            { label: '합계', value: '384,200원', emphasis: true },
            { label: '영수증', value: '22장' },
            { label: '식비', value: '186,500원' },
            { label: '교통비', value: '97,700원' },
            { label: '사무용품', value: '100,000원' },
          ],
        },
      ],
    },
  });
  await turn.useTool('present', { card: { kind: 'files', paths: [demo.file] } });
  await turn.say('겹치는 영수증 2장은 빼고 계산했어요.');
};
