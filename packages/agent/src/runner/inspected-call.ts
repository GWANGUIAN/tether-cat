import type { FileAccess, ToolRequest } from '@tethercat/core';

export interface CallContext {
  files: FileAccess;
  /** 명령이 실행될 위치입니다. */
  cwd: string;
}

/** 권한을 판단하고 실행하는 데 필요한 것을 정리한 호출입니다. */
export interface InspectedCall extends Omit<ToolRequest, 'signal'> {
  /** 이 입력으로만 실행합니다. 경로는 확인을 마친 실제 위치로 바꿉니다. */
  input: Record<string, unknown>;
  /** 있으면 묻지 않고 거부하며 에이전트에게 알립니다. */
  refusal?: string;
  /** 바꿀 파일의 실제 위치입니다. */
  editedFile?: string;
  /** 승인을 기다리는 동안 보여 준 내용이 달라지지 않았으면 `true`입니다. */
  isStillValid?: () => Promise<boolean>;
}
