import type { PermissionMode } from '@tethercat/protocol';

/** PC의 폴더 설정과 같은 이름을 씁니다. */
export const permissionOptions = [
  { value: 'read_only', label: '읽기 전용', description: '파일을 보기만 해요' },
  { value: 'ask', label: '확인 후 실행', description: '파일을 바꾸기 전에 물어봐요' },
  {
    value: 'auto_edit',
    label: '편집 자동 허용',
    description: '폴더 안의 파일은 묻지 않고 고쳐요. 명령은 항상 물어봐요',
  },
] as const satisfies readonly { value: PermissionMode; label: string; description: string }[];
