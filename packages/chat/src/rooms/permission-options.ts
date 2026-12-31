import { tr } from '@tethercat/i18n';
import type { PermissionMode } from '@tethercat/protocol';

/** PC의 폴더 설정과 같은 이름을 씁니다. */
export const permissionOptions = [
  {
    value: 'read_only',
    label: tr('읽기 전용', 'Read-only'),
    description: tr('파일을 보기만 해요', 'Only looks at files'),
  },
  {
    value: 'ask',
    label: tr('확인 후 실행', 'Ask first'),
    description: tr('파일을 바꾸기 전에 물어봐요', 'Asks before changing files'),
  },
  {
    value: 'auto_edit',
    label: tr('편집 자동 허용', 'Auto-accept edits'),
    description: tr(
      '폴더 안의 파일은 묻지 않고 고쳐요. 명령은 항상 물어봐요',
      'Edits files in the folder without asking. Always asks before commands',
    ),
  },
] as const satisfies readonly { value: PermissionMode; label: string; description: string }[];
