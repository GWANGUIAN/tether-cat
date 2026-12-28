import type { PermissionMode, Risk } from '@tethercat/protocol';

/** 판단에 필요한 만큼만 담은 도구 호출입니다. */
export interface ToolAction {
  /** `none`은 보기만 하는 호출입니다. 분류하지 못했으면 `unknown`입니다. */
  risk: Risk | 'none';
  /** 작업 폴더 밖이거나, 안인지 확인하지 못한 파일입니다. */
  isOutsideFolder?: boolean;
  /** 폴더 안의 편집이지만 자동으로 허용하지 않습니다. 설정이나 훅처럼 나중에 실행될 수 있는 파일입니다. */
  needsCare?: boolean;
}

export interface ApprovalContext {
  mode: PermissionMode;
  /** 사용자가 이번 작업 동안 편집을 허용했습니다. */
  editsAllowed: boolean;
}

export type ApprovalDecision =
  | { decision: 'allow' }
  /** `canAllowEdits`면 이번 작업의 나머지 편집까지 허용할 수 있습니다. */
  | { decision: 'ask'; canAllowEdits: boolean }
  | { decision: 'deny'; reason: 'outside_folder' | 'read_only' };

/**
 * 도구 호출을 허용할지 정하는 유일한 규칙입니다. 모든 호출이 이 함수를 지나야 합니다.
 * 브라우저와 연동 도구도 `risk`만 정하면 같은 규칙을 씁니다.
 */
export function decideApproval(
  { risk, isOutsideFolder = false, needsCare = false }: ToolAction,
  { mode, editsAllowed }: ApprovalContext,
): ApprovalDecision {
  if (isOutsideFolder) return { decision: 'deny', reason: 'outside_folder' };
  if (risk === 'none') return { decision: 'allow' };
  if (mode === 'read_only') return { decision: 'deny', reason: 'read_only' };
  if (risk !== 'edit' || needsCare) return { decision: 'ask', canAllowEdits: false };
  if (mode === 'auto_edit' || editsAllowed) return { decision: 'allow' };
  return { decision: 'ask', canAllowEdits: true };
}
