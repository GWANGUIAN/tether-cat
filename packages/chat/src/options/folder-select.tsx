import { tr } from '@tethercat/i18n';
import type { Snapshot } from '@tethercat/protocol';
import { Select } from '@tethercat/ui';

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
      label={tr('작업할 폴더', 'Working folder')}
      options={[
        { value: NONE, label: noneLabel },
        ...workspaces.map(({ id, name }) => ({ value: id, label: name })),
        ...(isKnown ? [] : [{ value, label: tr('해제한 폴더', 'Removed folder'), disabled: true }]),
      ]}
      value={value ?? NONE}
      onValueChange={(next) => onChange(next === NONE ? undefined : next)}
      {...(isKnown
        ? hint !== undefined && { hint }
        : {
            error: tr(
              'PC에서 해제한 폴더입니다. 다시 골라 주세요.',
              'This folder was removed on your PC. Choose another one.',
            ),
          })}
    />
  );
}
