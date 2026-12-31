import { AlertDialog, AlertDialogContent, Button, useToast } from '@tethercat/ui';
import { useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import type { ChangedFiles } from './changes-item.js';
import { FileDiff } from './file-diff.js';
import { t } from '../messages/index.js';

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
          title: t('changes.some-files-couldnt-be-undone'),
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
          {t('changes.files-changed-by-commands-arent')}
        </p>
      )}
      {files.map((file) => {
        const { path, canUndo: hasBackup } = file;
        const isUndone = undone.includes(path);
        return (
          <div key={path} className="flex flex-col items-end gap-1">
            <div className="w-full">
              <FileDiff
                diff={file}
                note={isUndone ? t('changes.this-file-was-undone') : undefined}
              />
            </div>
            {!isUndone &&
              (hasBackup ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('changes.undo-path', { path })}
                  disabled={!canUndo || isUndoing}
                  onClick={() => setAsking({ paths: [path] })}
                >
                  {t('changes.undo')}
                </Button>
              ) : (
                <p className="px-1 text-caption text-text-muted">
                  {t('changes.original-wasnt-kept')}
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
          {t('changes.undo-all')}
        </Button>
      )}
      <AlertDialog
        open={asking !== undefined}
        onOpenChange={(open) => !open && setAsking(undefined)}
      >
        {asking && (
          <AlertDialogContent
            title={
              asking.conflicts
                ? t('changes.some-files-changed-after-task')
                : t('changes.go-back-to-before-task')
            }
            description={
              asking.conflicts
                ? t('changes.these-files-changed-again-after', {
                    files: asking.conflicts.join(', '),
                  })
                : t('changes.changes-from-this-task')
            }
            cancelLabel={t('changes.cancel')}
            actionLabel={asking.conflicts ? t('changes.undo-anyway') : t('changes.undo')}
            tone="danger"
            onAction={() => void undo(asking)}
          />
        )}
      </AlertDialog>
    </div>
  );
}
