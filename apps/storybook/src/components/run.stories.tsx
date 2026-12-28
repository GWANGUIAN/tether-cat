import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Accordion,
  AccordionItem,
  PlanList,
  RunCard,
  RunTimeline,
  type TimelineItem,
} from '@tethercat/ui';
import { expect, fn, userEvent, within } from 'storybook/test';
import { planLabels, statusLabels } from '../labels.js';
import { Page, Specimen } from '../layout.js';

const onOpen = fn();

const meta = {
  title: '에이전트/진행',
  beforeEach: () => {
    onOpen.mockClear();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const RunCards: Story = {
  name: 'RunCard',
  render: () => (
    <Page className="gap-3">
      <RunCard
        state="running"
        stateLabel="작업 중"
        title="메일에서 회의록을 찾는 중"
        elapsed="1분 12초"
        steps="12단계"
        onOpen={onOpen}
      />
      <RunCard
        state="waiting"
        stateLabel="승인 필요"
        title="메일을 보내기 전에 확인이 필요합니다"
        elapsed="2분 3초"
        steps="18단계"
        onOpen={onOpen}
      />
      <RunCard
        state="done"
        stateLabel="완료"
        title="회의록 세 개를 한 장으로 정리했습니다"
        elapsed="4분 12초"
        steps="38단계"
        onOpen={onOpen}
      />
      <RunCard
        state="failed"
        stateLabel="실패"
        title="Chrome을 열지 못했습니다"
        elapsed="8초"
        steps="2단계"
        onOpen={onOpen}
      />
      <RunCard
        state="interrupted"
        stateLabel="중단함"
        title="사진 156장까지 옮기고 멈췄습니다"
        elapsed="52초"
        steps="9단계"
      />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /회의록을 찾는 중/ }));
    await expect(onOpen).toHaveBeenCalledOnce();
  },
};

const items: TimelineItem[] = [
  {
    type: 'group',
    id: 'prepare',
    label: '준비',
    meta: '3단계',
    status: 'done',
    children: [
      { type: 'step', id: 'p1', kind: 'think', label: '할 일을 나눴습니다', status: 'done' },
      { type: 'step', id: 'p2', kind: 'file', label: '회의 폴더를 확인했습니다', status: 'done' },
      { type: 'step', id: 'p3', kind: 'command', label: '파일 수를 셌습니다', status: 'done' },
    ],
  },
  { type: 'report', id: 'r1', content: '회의록 세 개를 찾았습니다. 월요일 것부터 읽겠습니다.' },
  {
    type: 'step',
    id: 's1',
    kind: 'connector',
    label: 'Gmail에서 메일을 찾았습니다',
    detail: '받은편지함에서 12개',
    status: 'done',
  },
  {
    type: 'step',
    id: 's2',
    kind: 'agent',
    label: '회의록을 나눠 읽었습니다',
    status: 'done',
    children: [
      { type: 'step', id: 'a1', kind: 'file', label: '월요일 회의록', status: 'done' },
      {
        type: 'step',
        id: 'a2',
        kind: 'web',
        label: '용어를 검색했습니다',
        detail: '응답이 없어 건너뛰었습니다',
        status: 'failed',
      },
    ],
  },
  {
    type: 'step',
    id: 's3',
    kind: 'browser',
    label: '사내 위키를 여는 중',
    status: 'running',
  },
];

export const Timeline: Story = {
  name: 'RunTimeline',
  render: () => (
    <Page>
      <RunTimeline label="작업 과정" items={items} statusLabels={statusLabels} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const group = canvas.getByRole('button', { name: /준비/ });
    await expect(canvas.queryByText(/할 일을 나눴습니다/)).not.toBeInTheDocument();
    await userEvent.click(group);
    await expect(group).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.getByText(/할 일을 나눴습니다/)).toBeVisible();
  },
};

const kinds = ['browser', 'file', 'command', 'web', 'connector', 'other'] as const;
const manySteps: TimelineItem[] = Array.from({ length: 200 }, (_, index) => ({
  type: 'step',
  id: String(index),
  kind: kinds[index % kinds.length] ?? 'other',
  label: `${String(index + 1)}번째 사진을 날짜 폴더로 옮겼습니다`,
  status: 'done',
  ...(index % 10 === 0 && { detail: '2026년 3월 폴더' }),
}));

export const TwoHundredSteps: Story = {
  name: '200단계 타임라인',
  render: () => (
    <Page>
      <Accordion type="single" collapsible>
        <AccordionItem value="steps" title="과정 보기" meta="200단계 · 17분 51초">
          <RunTimeline label="작업 과정" items={manySteps} statusLabels={statusLabels} />
        </AccordionItem>
      </Accordion>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const longTasks: number[] = [];
    const observer = new PerformanceObserver((list) => {
      longTasks.push(...list.getEntries().map((entry) => entry.duration));
    });
    observer.observe({ type: 'longtask' });
    await userEvent.click(canvas.getByRole('button', { name: /과정 보기/ }));
    await expect(await canvas.findByText(/^200번째/)).toBeInTheDocument();
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    observer.disconnect();
    // 화면이 멈췄다고 느끼지 않는 한계입니다. 검사 환경이 느릴 때를 생각해 넉넉히 잡았습니다.
    await expect(Math.max(0, ...longTasks)).toBeLessThan(500);
  },
};

export const Plans: Story = {
  name: 'PlanList',
  render: () => (
    <Page>
      <Specimen name="완료, 진행 중, 대기">
        <PlanList
          label="작업 계획"
          statusLabels={planLabels}
          items={[
            { text: '회의록 찾기', status: 'completed' },
            { text: '결정된 일 정리하기', status: 'in_progress' },
            { text: '메일로 보내기', status: 'pending' },
          ]}
        />
      </Specimen>
    </Page>
  ),
};
