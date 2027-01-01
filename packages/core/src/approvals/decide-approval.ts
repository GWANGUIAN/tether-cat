import type { PermissionMode, Risk } from '@tethercat/protocol';

/** 판단에 필요한 만큼만 담은 도구 호출입니다. */
export interface ToolAction {
  /** `none`은 보기만 하는 호출입니다. 분류하지 못했으면 `unknown`입니다. */
  risk: Risk | 'none';
  /** 작업 폴더 밖이거나, 안인지 확인하지 못한 파일입니다. */
  isOutsideFolder?: boolean;
  /**
   * 편집이나 명령이지만 자동으로 허용하지 않습니다. 설정이나 훅처럼 나중에 실행될 수 있는 파일을 고치거나,
   * 되돌리기 어렵거나, 무엇을 하는지 알 수 없는 명령입니다.
   */
  needsCare?: boolean;
}

export interface ApprovalContext {
  mode: PermissionMode;
  /** 사용자가 이번 작업 동안 편집을 허용했습니다. */
  editsAllowed: boolean;
  /**
   * 같은 곳의 같은 일을 묶어 허용했는지입니다. `available`이면 아직 허용하지 않았지만 고를 수 있습니다.
   * 어느 곳의 일인지 모르면 없습니다.
   */
  grant?: 'available' | 'given';
}

/**
 * 승인하면서 더 넓게 허용할 수 있는 범위입니다. 이번 작업의 편집, 같은 곳의 같은 일, 이 채팅의 권한
 * 바꾸기(`auto`) 중 하나만 제안합니다.
 */
export type ApprovalScope = 'edits' | 'similar' | 'auto';

/** 사이트나 연동 하나입니다. */
export interface GrantTarget {
  /** 서로 다른 대상은 반드시 달라야 합니다. */
  id: string;
  /** 승인 화면에 보일 이름입니다. */
  label: string;
}

/** 사용자가 이번 작업에서 허용했거나(`user`), 권한에 따라 묻지 않았습니다(`rule`). */
export type AllowedBy = 'user' | 'rule';

export type ApprovalDecision =
  /** `user`면 사용자가 이번 작업에서 허용한 일이고, `rule`이면 묻지 않기로 정해 둔 일입니다. */
  | { decision: 'allow'; by: AllowedBy }
  | { decision: 'ask'; widen?: ApprovalScope }
  | { decision: 'deny'; reason: 'outside_folder' | 'read_only' };

/**
 * 도구 호출을 허용할지 정하는 유일한 규칙입니다. 모든 호출이 이 함수를 지나야 합니다.
 * 브라우저와 연동 도구도 `risk`만 정하면 같은 규칙을 씁니다.
 */
export function decideApproval(
  { risk, isOutsideFolder = false, needsCare = false }: ToolAction,
  { mode, editsAllowed, grant }: ApprovalContext,
): ApprovalDecision {
  if (isOutsideFolder) return { decision: 'deny', reason: 'outside_folder' };
  if (risk === 'none') return { decision: 'allow', by: 'rule' };
  if (mode === 'read_only') return { decision: 'deny', reason: 'read_only' };
  if (needsCare) return { decision: 'ask' };
  switch (risk) {
    case 'edit':
      if (mode !== 'ask') return { decision: 'allow', by: 'rule' };
      return editsAllowed ? { decision: 'allow', by: 'user' } : { decision: 'ask', widen: 'edits' };
    case 'command':
    case 'interact':
      return mode === 'auto'
        ? { decision: 'allow', by: 'rule' }
        : { decision: 'ask', widen: 'auto' };
    case 'send':
    case 'publish':
    case 'change':
      if (grant === 'given') return { decision: 'allow', by: 'user' };
      return { decision: 'ask', ...(grant === 'available' && { widen: 'similar' }) };
    // 어떤 권한에서도 매번 묻습니다.
    case 'payment':
    case 'delete':
    case 'personal':
    case 'schedule':
    case 'unknown':
      return { decision: 'ask' };
  }
}
