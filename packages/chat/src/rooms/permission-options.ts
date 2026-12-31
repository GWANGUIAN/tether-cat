import type { PermissionMode } from '@tethercat/protocol';
import { t } from '../messages/index.js';

/** PC의 폴더 설정과 같은 이름을 씁니다. */
export const permissionOptions = [
  {
    value: 'read_only',
    label: t('rooms.read-only'),
    description: t('rooms.only-looks-at-files'),
  },
  {
    value: 'ask',
    label: t('rooms.ask-first'),
    description: t('rooms.asks-before-changing-files'),
  },
  {
    value: 'auto_edit',
    label: t('rooms.auto-accept-edits'),
    description: t('rooms.edits-files-in-folder-without'),
  },
] as const satisfies readonly { value: PermissionMode; label: string; description: string }[];
