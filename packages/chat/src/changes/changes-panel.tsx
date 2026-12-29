import { AlertDialog, AlertDialogContent, Button, useToast } from '@tethercat/ui';
import { useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import type { ChangedFiles } from './changes-item.js';
import { FileDiff } from './file-diff.js';

export interface ChangesPanelProps {
  item: ChangedFiles | undefined;
  /** 명령을 실행한 작업입니다. */
  hasCommand: boolean;
  /** PC와 이어져 있고 방이 쉬고 있습니다. */
  canUndo: boolean;
}

/** 사용자에게 확인받을 되돌리기입니다. */
interface Asking {
  paths: string[];
  /** 작업 뒤에 바뀌어, 되돌리면 그 내용이 사라지는 파일입니다. */
  conflicts?: string[];
}

/** 작업이 바꾼 파일을 비교하고 되돌립니다. */
export function ChangesPanel({ item, hasCommand, canUndo }: ChangesPanelProps) {
  const { client, roomId, report } = useChatActions();
  const toast = useToast();
  const [asking, setAsking] = useState<Asking>();
  const [isUndoing, setIsUndoing] = useState(false);
  const { runId, files = [], undone = [] } = item ?? {};
  const undoable = files
    .filter(({ path, canUndo: hasBackup }) => hasBackup && !undone.includes(path))
    .map(({ path }) => path);

  const undo = async ({ paths, conflicts }: Asking) => {
    if (runId === undefined) return;
    setIsUndoing(true);
    try {
      const overwrite = conflicts !== undefined;
      const result = await client.undoFiles(roomId, { runId, paths, overwrite });
      if (result.status === 'conflict') setAsking({ paths, conflicts: result.paths });
      else if (result.failed.length > 0) {
        toast({
          title: '되돌리지 못한 파일이 있어요',
          description: result.failed.join(', '),
          tone: 'danger',
        });
      }
    } catch (error) {
      report(error);
    } finally {
      setIsUndoing(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {hasCommand && (
        <p className="text-caption text-text-muted">
          명령이 바꾼 파일은 여기에 나오지 않고 되돌릴 수도 없어요.
        </p>
      )}
      {files.map((file) => {
        const { path, canUndo: hasBackup } = file;
        const isUndone = undone.includes(path);
        return (
          <div key={path} className="flex flex-col items-end gap-1">
            <div className="w-full">
              <FileDiff diff={file} note={isUndone ? '이 파일은 되돌렸어요.' : undefined} />
            </div>
            {!isUndone &&
              (hasBackup ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`${path} 되돌리기`}
                  disabled={!canUndo || isUndoing}
                  onClick={() => setAsking({ paths: [path] })}
                >
                  되돌리기
                </Button>
              ) : (
                <p className="px-1 text-caption text-text-muted">
                  원래 내용을 보관하지 않아 되돌릴 수 없어요.
                </p>
              ))}
          </div>
        );
      })}
      {undoable.length > 1 && (
        <Button
          variant="secondary"
          block
          loading={isUndoing}
          disabled={!canUndo}
          onClick={() => setAsking({ paths: undoable })}
        >
          모두 되돌리기
        </Button>
      )}
      <AlertDialog
        open={asking !== undefined}
        onOpenChange={(open) => !open && setAsking(undefined)}
      >
        {asking && (
          <AlertDialogContent
            title={
              asking.conflicts ? '작업 뒤에 바뀐 파일이 있어요' : '작업하기 전으로 되돌릴까요?'
            }
            description={
              asking.conflicts
                ? `${asking.conflicts.join(', ')} 파일은 작업 뒤에 또 바뀌었어요. 되돌리면 그 내용이 사라져요.`
                : '이 작업이 바꾼 내용이 사라지고, 새로 만든 파일은 지워져요.'
            }
            cancelLabel="취소"
            actionLabel={asking.conflicts ? '그래도 되돌리기' : '되돌리기'}
            tone="danger"
            onAction={() => void undo(asking)}
          />
        )}
      </AlertDialog>
    </div>
  );
}
