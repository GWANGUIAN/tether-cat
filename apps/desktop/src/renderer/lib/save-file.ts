import { useToast } from '@tethercat/ui';
import { useCallback } from 'react';
import type { IpcResult } from '../../shared/ipc-contract.js';
import { desktop, errorMessage, unwrap } from './desktop.js';
import { t } from '../../messages/index.js';

/** 저장이 끝나면 알리고, 저장한 폴더를 열 수 있게 합니다. 저장했으면 `true`입니다. */
export function useSave() {
  const toast = useToast();
  return useCallback(
    async (saving: Promise<IpcResult<{ savedId?: string | undefined }>>): Promise<boolean> => {
      const fail = (error: unknown) => toast({ title: errorMessage(error), tone: 'danger' });
      try {
        const { savedId } = await unwrap(saving);
        if (savedId === undefined) return false;
        toast({
          title: t('save-file.saved'),
          tone: 'success',
          action: {
            label: t('save-file.show-in-folder'),
            onSelect: () => void unwrap(desktop.revealSaved({ savedId })).catch(fail),
          },
        });
        return true;
      } catch (error) {
        fail(error);
        return false;
      }
    },
    [toast],
  );
}
