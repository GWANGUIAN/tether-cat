import type { RunState, TimelineItem } from '@tethercat/protocol';
import {
  Markdown,
  PlanList,
  RunTimeline,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type TimelineItem as TimelineRow,
} from '@tethercat/ui';
import { useMemo } from 'react';
import { CardView } from '../cards/card-view.js';
import { ChangesPanel } from '../changes/changes-panel.js';
import { type RunTab, useChatActions } from '../chat-actions.js';
import { countSteps } from '../conversation/rows.js';
import { markdownLabels, planStatusLabels, stepKindLabels, stepStatusLabels } from '../labels.js';
import { BrowserView } from './browser-view.js';
import { formatDuration } from './format-duration.js';
import { groupSteps, type ProcessItem } from './group-steps.js';

const statusTexts: Record<RunState['status'], string> = {
  running: '작업 중',
  done: '완료',
  failed: '실패',
  interrupted: '중단함',
};

/** 작업의 상태, 단계 수, 걸린 시간입니다. */
export function describeRun(run: RunState, isOnline: boolean): string {
  const status = run.status === 'running' && !isOnline ? '확인하는 중' : statusTexts[run.status];
  return [
    status,
    `${countSteps(run)}단계`,
    ...(run.durationMs === undefined ? [] : [formatDuration(run.durationMs)]),
  ].join(' · ');
}

export interface RunDetailsProps {
  run: RunState;
  /** 이 작업이 있는 방의 대화입니다. */
  items: readonly TimelineItem[];
  /** 처음 보여 줄 탭입니다. */
  tab: RunTab;
  isOnline: boolean;
  /** PC와 이어져 있고 방이 쉬고 있습니다. */
  canUndo: boolean;
}

/** 작업 하나의 과정, 화면, 결과, 바뀐 파일을 나눠 보여 줍니다. */
export function RunDetails({ run, items, tab, isOnline, canUndo }: RunDetailsProps) {
  const { process, results } = useMemo(() => splitRun(run, items), [run, items]);
  const { openLink } = useChatActions();
  const changes = items.find((item) => item.kind === 'files' && item.runId === run.id);
  const hasCommand = run.steps.some(({ kind }) => kind === 'command');
  const usesBrowser = run.steps.some(({ kind }) => kind === 'browser');
  const hidden = countSteps(run) - run.steps.length;
  return (
    <Tabs defaultValue={tab}>
      <TabsList className="w-full">
        <TabsTrigger value="process">과정</TabsTrigger>
        {usesBrowser && <TabsTrigger value="screen">화면</TabsTrigger>}
        <TabsTrigger value="result">결과</TabsTrigger>
        {(changes ?? hasCommand) && <TabsTrigger value="changes">바뀐 파일</TabsTrigger>}
      </TabsList>
      <TabsContent value="process" className="flex flex-col gap-4">
        {run.plan.length > 0 && (
          <PlanList label="할 일" items={run.plan} statusLabels={planStatusLabels} />
        )}
        {hidden > 0 && (
          <p className="text-caption text-text-muted">
            앞의 {hidden}단계는 이전 대화를 불러오면 볼 수 있어요.
          </p>
        )}
        <RunTimeline
          label="작업 과정"
          statusLabels={stepStatusLabels}
          items={process.map((item) => toRow(item, openLink))}
        />
      </TabsContent>
      {usesBrowser && (
        <TabsContent value="screen">
          <BrowserView isRunning={run.status === 'running'} isOnline={isOnline} />
        </TabsContent>
      )}
      <TabsContent value="result" className="flex flex-col gap-4">
        {results.length === 0 && (
          <p className="py-6 text-center text-label text-text-muted">
            {run.status === 'running' ? '아직 결과가 없어요.' : '남긴 결과가 없어요.'}
          </p>
        )}
        {results.map((item) =>
          item.kind === 'card' ? (
            <CardView key={item.id} card={item.card} isLatest={false} />
          ) : (
            <Markdown key={item.id} labels={markdownLabels} onOpenLink={openLink}>
              {item.markdown}
            </Markdown>
          ),
        )}
      </TabsContent>
      <TabsContent value="changes">
        <ChangesPanel
          item={changes?.kind === 'files' ? changes : undefined}
          hasCommand={hasCommand}
          canUndo={canUndo}
        />
      </TabsContent>
    </Tabs>
  );
}

type Result = Extract<TimelineItem, { kind: 'card' | 'assistant' }>;

/** 마지막 단계보다 먼저 쓴 글은 과정이고, 카드와 그 뒤의 글은 결과입니다. */
function splitRun(
  run: RunState,
  items: readonly TimelineItem[],
): { process: ProcessItem[]; results: Result[] } {
  const lastStepSeq = run.steps.at(-1)?.seq ?? 0;
  const own = items.filter(
    (item): item is Result =>
      item.runId === run.id && (item.kind === 'card' || item.kind === 'assistant'),
  );
  const isNote = (item: Result) =>
    item.kind === 'assistant' && (run.status === 'running' || item.seq < lastStepSeq);
  const notes = own.flatMap((item) =>
    item.kind === 'assistant' && isNote(item)
      ? [{ id: item.id, seq: item.seq, markdown: item.markdown }]
      : [],
  );
  return {
    process: groupSteps(run.steps, notes),
    results: own.filter((item) => !isNote(item)),
  };
}

function toRow(item: ProcessItem, openLink: (url: string) => void): TimelineRow {
  if (item.type === 'note') {
    return {
      type: 'report',
      id: item.id,
      content: (
        <Markdown labels={markdownLabels} onOpenLink={openLink}>
          {item.markdown}
        </Markdown>
      ),
    };
  }
  const children = item.children.map((child) => toRow(child, openLink));
  if (item.type === 'group') {
    return {
      type: 'group',
      id: item.id,
      label: item.kind === undefined ? '여러 작업' : stepKindLabels[item.kind],
      meta: `${item.stepCount}단계`,
      status: 'done',
      children,
    };
  }
  const { id, kind, label, status, detail } = item.step;
  const isCut = status === 'interrupted';
  return {
    type: 'step',
    id,
    kind,
    label,
    // 끝내지 못한 단계도 눈에 띄어야 합니다.
    status: isCut ? 'failed' : status,
    ...((detail !== undefined || isCut) && { detail: detail ?? '도중에 멈췄어요' }),
    children,
  };
}
