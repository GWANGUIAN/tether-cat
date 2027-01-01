import type { PermissionMode, Snapshot } from '@tethercat/protocol';
import { t } from '../messages/index.js';

interface PermissionOption {
  value: PermissionMode;
  label: string;
  description: string;
}

/** 좁은 권한부터 적습니다. */
const permissionOptions: readonly PermissionOption[] = [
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
  {
    value: 'auto',
    label: t('rooms.auto'),
    description: t('rooms.works-mostly-without-asking'),
  },
];

/** 이 PC에서 고를 수 있는 권한입니다. 이전 버전의 PC에는 모르는 권한을 보내지 않습니다. */
export const permissionOptionsFor = (
  pc: Pick<Snapshot['pc'], 'autoMode'> | undefined,
): readonly PermissionOption[] =>
  permissionOptions.filter(({ value }) => value !== 'auto' || pc?.autoMode === true);

export const permissionLabel = (mode: PermissionMode): string =>
  permissionOptions.find(({ value }) => value === mode)?.label ?? mode;
