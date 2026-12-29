import type { StepState } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { groupSteps, type ProcessItem } from './group-steps.js';

const step = (seq: number, changes: Partial<StepState> = {}): StepState => ({
  id: `s${seq}`,
  seq,
  kind: 'file',
  label: `${seq}번째`,
  status: 'done',
  ...changes,
});
const many = (count: number, change: (seq: number) => Partial<StepState> = () => ({})) =>
  Array.from({ length: count }, (_, index) => step(index + 1, change(index + 1)));

/** 접힌 묶음을 펼치지 않고 보이는 것입니다. */
const shape = (items: readonly ProcessItem[]): unknown[] =>
  items.map((item) => {
    if (item.type === 'note') return item.markdown;
    if (item.type === 'group') return `${item.kind ?? '여러 가지'} ${item.stepCount}`;
    return item.children.length > 0 ? [item.step.id, ...shape(item.children)] : item.step.id;
  });
const allSteps = (items: readonly ProcessItem[]): string[] =>
  items.flatMap((item) => {
    if (item.type === 'note') return [];
    return [...(item.type === 'step' ? [item.step.id] : []), ...allSteps(item.children)];
  });

describe('groupSteps', () => {
  it('이어진 비슷한 단계만 묶고, 실패하거나 진행 중인 단계는 밖에 둡니다', () => {
    const steps = [
      ...many(4),
      step(5, { status: 'failed' }),
      step(6),
      step(7),
      step(8, { kind: 'web' }),
      step(9, { status: 'running' }),
    ];
    expect(shape(groupSteps(steps))).toEqual(['file 4', 's5', 's6', 's7', 's8', 's9']);
  });

  it('작업 중에 쓴 글을 시간 순서대로 놓고, 앞뒤 단계를 함께 묶지 않습니다', () => {
    const notes = [{ id: 'n', seq: 3.5, markdown: '셋을 읽었습니다.' }];
    expect(shape(groupSteps(many(6), notes))).toEqual(['file 3', '셋을 읽었습니다.', 'file 3']);
  });

  it('하위 단계의 실패도 가려지지 않습니다', () => {
    const steps = [
      step(1, { kind: 'agent' }),
      step(2, { kind: 'agent' }),
      step(3, { kind: 'agent' }),
      ...[4, 5, 6].map((seq) => step(seq, { parentId: 's3' })),
      step(7, { parentId: 's3', status: 'failed' }),
      step(8, { parentId: 'missing' }),
    ];
    expect(shape(groupSteps(steps))).toEqual(['s1', 's2', ['s3', 'file 3', 's7'], 's8']);
  });

  it('종류가 섞인 200단계도 짧게 묶고, 모든 단계를 한 번씩 담습니다', () => {
    const kinds = ['file', 'web', 'command'] as const;
    const steps = many(200, (seq) => ({
      kind: kinds[seq % 3] ?? 'other',
      ...(seq === 77 && { status: 'failed' as const }),
    }));
    const items = groupSteps(steps);
    expect(items.length).toBeLessThanOrEqual(20);
    expect(shape(items)).toContain('s77');
    expect(allSteps(items)).toEqual(steps.map(({ id }) => id));
  });

  it('단계가 더해져도 묶음의 ID가 그대로입니다', () => {
    const [before] = groupSteps(many(3));
    const [after] = groupSteps(many(9));
    expect(before).toMatchObject({ type: 'group', id: 'group:s1' });
    expect(after).toMatchObject({ type: 'group', id: 'group:s1', stepCount: 9 });
  });
});
