import { errorMessage } from '@tethercat/chat';
import { tr } from '@tethercat/i18n';
import { MAX_PC_NAME_LENGTH } from '@tethercat/protocol';
import { PcNameForm } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import type { Pc } from './pc.js';
import { isPcOnline, usePcName } from './pc-status.js';

export interface RenamePcFormProps {
  pc: Pc;
  submitLabel: string;
  onDone: () => void;
}

/** 이름은 PC에 저장합니다. PC와 이어져 있을 때만 바꿀 수 있습니다. */
export function RenamePcForm({ pc, submitLabel, onDone }: RenamePcFormProps) {
  const name = usePcName(pc);
  const state = useSyncExternalStore(pc.client.subscribe, pc.client.getState);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const isOnline = isPcOnline(state);
  const computerName = state.snapshot?.pc.computerName;
  const isOld = isOnline && computerName === undefined;

  const save = async (value: string) => {
    setIsSaving(true);
    setError(undefined);
    try {
      await pc.client.renamePc(value);
      onDone();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PcNameForm
      name={name}
      label={tr('PC 이름', 'PC name')}
      hint={
        isOld
          ? tr(
              'PC 앱을 업데이트하면 이름을 바꿀 수 있어요.',
              'Update the PC app to change its name.',
            )
          : isOnline
            ? tr(
                '이 PC와 연결된 모든 폰에 보여요. 비우면 컴퓨터 이름으로 돌아가요.',
                'All phones connected to this PC show this name. Leave it blank to use the computer’s name.',
              )
            : tr(
                'PC와 연결되면 이름을 바꿀 수 있어요.',
                'You can rename it once your PC is connected.',
              )
      }
      placeholder={computerName}
      submitLabel={submitLabel}
      maxLength={MAX_PC_NAME_LENGTH}
      disabled={!isOnline || isOld}
      pending={isSaving}
      error={error}
      onSubmit={(value) => void save(value)}
    />
  );
}
