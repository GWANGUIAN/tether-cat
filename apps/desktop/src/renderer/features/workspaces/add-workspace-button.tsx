import { FolderPlusIcon } from '@phosphor-icons/react';
import { AppErrorException } from '@tethercat/protocol';
import { Banner, Button } from '@tethercat/ui';
import { useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

/** 운영체제의 폴더 선택 창을 엽니다. 왜 추가할 수 없는지는 사라지지 않는 안내로 보여 줍니다. */
export function AddWorkspaceButton({ app }: Pick<AppState, 'app'>) {
  const [error, setError] = useState<{ message: string; needsPermission: boolean }>();
  const [pending, setPending] = useState(false);
  const add = async () => {
    setPending(true);
    setError(undefined);
    try {
      await unwrap(desktop.addWorkspace());
    } catch (reason) {
      setError({
        message: errorMessage(reason),
        needsPermission:
          reason instanceof AppErrorException && reason.appError.code === 'PERMISSION_DENIED',
      });
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        variant="secondary"
        icon={<FolderPlusIcon weight="bold" />}
        loading={pending}
        onClick={() => void add()}
      >
        {t('workspaces.add-folder')}
      </Button>
      {error !== undefined && (
        <Banner
          role="alert"
          tone="danger"
          title={error.message}
          className="self-stretch"
          action={
            app.platform === 'macos' &&
            error.needsPermission && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void desktop.openFolderPermissions()}
              >
                {t('workspaces.open-settings')}
              </Button>
            )
          }
        />
      )}
    </div>
  );
}
