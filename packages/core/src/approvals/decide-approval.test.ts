import { type PermissionMode, permissionModeSchema, riskSchema } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { type ApprovalContext, decideApproval, type ToolAction } from './decide-approval.js';

const decide = (action: ToolAction, mode: PermissionMode, context: Partial<ApprovalContext> = {}) =>
  decideApproval(action, { mode, editsAllowed: false, ...context });

const everyContext = [true, false].flatMap((editsAllowed) => [
  { editsAllowed },
  { editsAllowed, grant: 'available' as const },
  { editsAllowed, grant: 'given' as const },
]);

describe('권한 표', () => {
  it.each([
    // 모드, 읽기, 편집, 버튼, 명령, 보내기, 분류하지 못함
    ['read_only', 'allow', 'deny', 'deny', 'deny', 'deny', 'deny'],
    ['ask', 'allow', 'ask', 'ask', 'ask', 'ask', 'ask'],
    ['auto_edit', 'allow', 'allow', 'ask', 'ask', 'ask', 'ask'],
    ['auto', 'allow', 'allow', 'allow', 'allow', 'ask', 'ask'],
  ] as const)(
    '%s: 읽기 %s, 편집 %s, 버튼 %s, 명령 %s, 보내기 %s, 모르는 도구 %s',
    (mode, ...expected) => {
      const risks = ['none', 'edit', 'interact', 'command', 'send', 'unknown'] as const;
      expect(risks.map((risk) => decide({ risk }, mode).decision)).toEqual(expected);
    },
  );

  it('되돌리기 어려운 일은 어떤 권한과 허용으로도 매번 묻습니다', () => {
    for (const risk of ['payment', 'delete', 'personal', 'schedule', 'unknown'] as const) {
      for (const mode of ['ask', 'auto_edit', 'auto'] as const) {
        for (const context of everyContext) {
          expect(decide({ risk }, mode, context)).toEqual({ decision: 'ask' });
        }
      }
    }
  });

  it('권한만으로는 보내기, 게시, 바꾸기를 허용하지 않습니다', () => {
    for (const risk of ['send', 'publish', 'change'] as const) {
      for (const mode of ['ask', 'auto_edit', 'auto'] as const) {
        expect(decide({ risk }, mode, { editsAllowed: true })).toEqual({ decision: 'ask' });
        expect(decide({ risk }, mode, { grant: 'available' })).toEqual({
          decision: 'ask',
          widen: 'similar',
        });
        expect(decide({ risk }, mode, { grant: 'given' })).toEqual({
          decision: 'allow',
          by: 'user',
        });
      }
    }
  });

  it('조심해야 하는 편집과 명령은 더 넓게 허용하자고도 하지 않습니다', () => {
    for (const risk of ['edit', 'command'] as const) {
      for (const mode of ['ask', 'auto_edit', 'auto'] as const) {
        for (const context of everyContext) {
          expect(decide({ risk, needsCare: true }, mode, context)).toEqual({ decision: 'ask' });
        }
      }
    }
  });

  it('읽기 전용에서는 보기만 합니다', () => {
    for (const risk of riskSchema.options) {
      for (const context of everyContext) {
        expect(decide({ risk }, 'read_only', context)).toEqual({
          decision: 'deny',
          reason: 'read_only',
        });
      }
    }
  });

  it('폴더 밖은 모든 모드에서 묻지도 않고 거부합니다', () => {
    for (const mode of permissionModeSchema.options) {
      for (const risk of ['none', ...riskSchema.options] as const) {
        for (const context of everyContext) {
          expect(decide({ risk, isOutsideFolder: true }, mode, context).decision).toBe('deny');
        }
      }
    }
  });

  it('카드마다 넓히는 방법을 하나만 제안합니다', () => {
    expect(decide({ risk: 'edit' }, 'ask')).toEqual({ decision: 'ask', widen: 'edits' });
    expect(decide({ risk: 'command' }, 'ask')).toEqual({ decision: 'ask', widen: 'auto' });
    expect(decide({ risk: 'interact' }, 'auto_edit')).toEqual({ decision: 'ask', widen: 'auto' });
  });

  it('작업 동안의 편집 허용은 평범한 편집에만 씁니다', () => {
    const context = { editsAllowed: true };
    expect(decide({ risk: 'edit' }, 'ask', context).decision).toBe('allow');
    expect(decide({ risk: 'command' }, 'ask', context).decision).toBe('ask');
    expect(decide({ risk: 'interact' }, 'ask', context).decision).toBe('ask');
  });
});
