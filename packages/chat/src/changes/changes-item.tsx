import type { TimelineItem } from '@tethercat/protocol';
import { List, ListItem } from '@tethercat/ui';
import { useChatActions } from '../chat-actions.js';
import { changeLabels } from '../labels.js';
import { t } from '../messages/index.js';

export type ChangedFiles = Extract<TimelineItem, { kind: 'files' }>;

const VISIBLE_FILES = 3;

/** 작업이 바꾼 파일의 요약입니다. 누르면 비교하고 되돌리는 화면을 엽니다. */
export function ChangesItem({ item: { runId, files, undone } }: { item: ChangedFiles }) {
  const { openRun } = useChatActions();
  const open = () => openRun(runId, 'changes');
  const visible = files.length > VISIBLE_FILES + 1 ? files.slice(0, VISIBLE_FILES) : files;
  return (
    <List variant="card" aria-label={t('changes.changed-files')}>
      {visible.map(({ path, change, additions, deletions }) => (
        <ListItem
          key={path}
          title={<span className="wrap-anywhere">{path}</span>}
          description={undone.includes(path) ? t('changes.undone') : changeLabels[change]}
          meta={[additions > 0 && `+${additions}`, deletions > 0 && `−${deletions}`]
            .filter(Boolean)
            .join(' ')}
          chevron
          onSelect={open}
        />
      ))}
      {visible.length < files.length && (
        <ListItem
          title={t('changes.view-all-count-changed-files', { count: files.length })}
          chevron
          onSelect={open}
        />
      )}
    </List>
  );
}
