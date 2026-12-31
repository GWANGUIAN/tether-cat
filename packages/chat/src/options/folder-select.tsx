import type { Snapshot } from '@tethercat/protocol';
import { Select } from '@tethercat/ui';
import { t } from '../messages/index.js';

/** Radix는 빈 문자열을 값으로 쓸 수 없습니다. */
const NONE = 'none';

export interface FolderSelectProps {
  workspaces: Snapshot['workspaces'];
  value: string | undefined;
  onChange: (workspaceId: string | undefined) => void;
  /** 고르지 않았을 때의 이름입니다. 예: "폴더 없이" */
  noneLabel: string;
  hint?: string;
}

/** PC에 등록한 작업 폴더를 고릅니다. */
export function FolderSelect({ workspaces, value, onChange, noneLabel, hint }: FolderSelectProps) {
  const isKnown = value === undefined || workspaces.some(({ id }) => id === value);
  return (
    <Select
      label={t('options.working-folder')}
      options={[
        { value: NONE, label: noneLabel },
        ...workspaces.map(({ id, name }) => ({ value: id, label: name })),
        ...(isKnown ? [] : [{ value, label: t('options.removed-folder'), disabled: true }]),
      ]}
      value={value ?? NONE}
      onValueChange={(next) => onChange(next === NONE ? undefined : next)}
      {...(isKnown
        ? hint !== undefined && { hint }
        : {
            error: t('options.this-folder-was-removed'),
          })}
    />
  );
}
