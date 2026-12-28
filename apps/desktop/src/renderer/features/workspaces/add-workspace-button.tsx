import { FolderPlusIcon } from '@phosphor-icons/react';
import { Banner, Button } from '@tethercat/ui';
import { useState } from 'react';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';

/** Windows의 폴더 선택 창을 엽니다. 왜 추가할 수 없는지는 사라지지 않는 안내로 보여 줍니다. */
export function AddWorkspaceButton() {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const add = async () => {
    setPending(true);
    setError(undefined);
    try {
      await unwrap(desktop.addWorkspace());
    } catch (reason) {
      setError(errorMessage(reason));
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
        폴더 추가
      </Button>
      {error !== undefined && (
        <Banner role="alert" tone="danger" title={error} className="self-stretch" />
      )}
    </div>
  );
}
