import { type PermissionMode, permissionModeSchema, riskSchema } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { decideApproval, type ToolAction } from './decide-approval.js';

const decide = (action: ToolAction, mode: PermissionMode, editsAllowed = false) =>
  decideApproval(action, { mode, editsAllowed }).decision;

describe('권한 표', () => {
  it.each([
    // 모드, 읽기, 편집, 명령, 분류하지 못함
    ['read_only', 'allow', 'deny', 'deny', 'deny'],
    ['ask', 'allow', 'ask', 'ask', 'ask'],
    ['auto_edit', 'allow', 'allow', 'ask', 'ask'],
  ] as const)('%s: 읽기 %s, 편집 %s, 명령 %s, 모르는 도구 %s', (mode, ...expected) => {
    const risks = ['none', 'edit', 'command', 'unknown'] as const;
    expect(risks.map((risk) => decide({ risk }, mode))).toEqual(expected);
  });

  it('영향이 있는 동작은 어떤 설정으로도 자동으로 허용하지 않습니다', () => {
    const risks = riskSchema.options.filter((risk) => risk !== 'edit');
    expect(risks).toContain('delete');
    for (const risk of risks) {
      for (const mode of permissionModeSchema.options) {
        for (const editsAllowed of [true, false]) {
          const result = decideApproval({ risk }, { mode, editsAllowed });
          expect(result).toEqual(
            mode === 'read_only'
              ? { decision: 'deny', reason: 'read_only' }
              : { decision: 'ask', canAllowEdits: false },
          );
        }
      }
    }
  });

  it('폴더 밖은 모든 모드에서 묻지도 않고 거부합니다', () => {
    for (const mode of permissionModeSchema.options) {
      for (const risk of ['none', ...riskSchema.options] as const) {
        expect(decide({ risk, isOutsideFolder: true }, mode, true)).toBe('deny');
      }
    }
  });

  it('작업 동안의 편집 허용은 평범한 편집에만 씁니다', () => {
    expect(decide({ risk: 'edit' }, 'ask', true)).toBe('allow');
    expect(decide({ risk: 'edit' }, 'read_only', true)).toBe('deny');
    expect(decide({ risk: 'edit', needsCare: true }, 'ask', true)).toBe('ask');
    expect(decide({ risk: 'edit', needsCare: true }, 'auto_edit')).toBe('ask');
  });
});
