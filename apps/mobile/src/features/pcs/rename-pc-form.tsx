import { errorMessage } from '@tethercat/chat';
import { MAX_PC_NAME_LENGTH } from '@tethercat/protocol';
import { PcNameForm } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import type { Pc } from './pc.js';
import { isPcOnline, usePcName } from './pc-status.js';
import { t } from '../../messages/index.js';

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
      label={t('pcs.pc-name')}
      hint={
        isOld
          ? t('pcs.update-pc-app-to-change')
          : isOnline
            ? t('pcs.all-phones-connected')
            : t('pcs.you-can-rename-it-once')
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
