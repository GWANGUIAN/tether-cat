import type { StepKind, StepState } from '@tethercat/protocol';

export interface ProcessStep {
  type: 'step';
  step: StepState;
  /** 하위 에이전트처럼 이 단계 안에서 한 일입니다. */
  children: ProcessItem[];
}
/** 접어 둔 단계입니다. 실패하거나 진행 중인 단계는 들어 있지 않습니다. */
export interface ProcessGroup {
  type: 'group';
  id: string;
  /** 모두 같은 종류면 있습니다. */
  kind?: StepKind;
  stepCount: number;
  children: ProcessItem[];
}
/** 작업 중간에 에이전트가 쓴 글입니다. */
export interface ProcessNote {
  type: 'note';
  id: string;
  seq: number;
  markdown: string;
}
export type ProcessItem = ProcessStep | ProcessGroup | ProcessNote;

/** 이만큼 이어지면 묶습니다. 둘은 접어도 자리가 거의 줄지 않습니다. */
const MIN_GROUP = 3;
/** 비슷한 단계를 묶어도 이보다 길면 종류와 관계없이 다시 묶습니다. */
const MAX_ITEMS = 30;
const CHUNK = 20;

/**
 * 작업 과정을 훑어보기 쉽게 묶습니다. 실패하거나 끝나지 않은 단계는 묶지 않아, 접힌 묶음이나 상위
 * 단계에 가려지지 않습니다.
 */
export function groupSteps(
  steps: readonly StepState[],
  notes: readonly Omit<ProcessNote, 'type'>[] = [],
): ProcessItem[] {
  const ids = new Set(steps.map(({ id }) => id));
  const childrenOf = Map.groupBy(steps, ({ parentId }) =>
    // 기록을 중간부터 받아 상위 단계가 없으면 바깥에 놓습니다.
    parentId !== undefined && ids.has(parentId) ? parentId : undefined,
  );
  const build = (parentId: string | undefined): ProcessItem[] => {
    const items: (ProcessStep | ProcessNote)[] = (childrenOf.get(parentId) ?? []).map((step) => ({
      type: 'step',
      step,
      children: build(step.id),
    }));
    if (parentId === undefined) {
      items.push(...notes.map((note): ProcessNote => ({ type: 'note', ...note })));
      items.sort((a, b) => seqOf(a) - seqOf(b));
    }
    return fold(items);
  };
  return build(undefined);
}

const seqOf = (item: ProcessStep | ProcessNote) =>
  item.type === 'step' ? item.step.seq : item.seq;

function fold(items: readonly ProcessItem[]): ProcessItem[] {
  const similar = splitRuns(items, (item) =>
    item.type === 'step' && isQuiet(item) ? item.step.kind : undefined,
  ).flatMap(({ key, items: run }) =>
    key === undefined || run.length < MIN_GROUP ? run : [toGroup(run, key)],
  );
  if (similar.length <= MAX_ITEMS) return similar;
  return splitRuns(similar, (item) => (isQuiet(item) ? 'quiet' : undefined)).flatMap(
    ({ key, items: run }) => {
      if (key === undefined || run.length < MIN_GROUP) return run;
      return Array.from({ length: Math.ceil(run.length / CHUNK) }, (_, index) =>
        run.slice(index * CHUNK, (index + 1) * CHUNK),
      ).flatMap((chunk) => (chunk.length < MIN_GROUP ? chunk : [toGroup(chunk)]));
    },
  );
}

/** 안쪽까지 모두 잘 끝났습니다. */
function isQuiet(item: ProcessItem): boolean {
  if (item.type === 'note') return false;
  return item.type === 'group' || (item.step.status === 'done' && item.children.every(isQuiet));
}

function toGroup(children: ProcessItem[], kind?: StepKind): ProcessGroup {
  return {
    type: 'group',
    // 뒤에 단계가 더해져도 그대로라 펼친 묶음이 닫히지 않습니다.
    id: `group:${children[0] ? idOf(children[0]) : ''}`,
    ...(kind !== undefined && { kind }),
    stepCount: children.reduce((sum, item) => sum + countSteps(item), 0),
    children,
  };
}

const idOf = (item: ProcessItem) => (item.type === 'step' ? item.step.id : item.id);

function countSteps(item: ProcessItem): number {
  if (item.type === 'note') return 0;
  if (item.type === 'group') return item.stepCount;
  return 1 + item.children.reduce((sum, child) => sum + countSteps(child), 0);
}

/** 이어진 항목을 같은 열쇠끼리 나눕니다. */
function splitRuns<K extends string>(
  items: readonly ProcessItem[],
  keyOf: (item: ProcessItem) => K | undefined,
): { key: K | undefined; items: ProcessItem[] }[] {
  const runs: { key: K | undefined; items: ProcessItem[] }[] = [];
  for (const item of items) {
    const key = keyOf(item);
    const last = runs.at(-1);
    if (last && last.key === key) last.items.push(item);
    else runs.push({ key, items: [item] });
  }
  return runs;
}
