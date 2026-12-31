import { tr } from '@tethercat/i18n';
import type { TimelineItem } from '@tethercat/protocol';
import { List, ListItem } from '@tethercat/ui';
import { useChatActions } from '../chat-actions.js';
import { changeLabels } from '../labels.js';

export type ChangedFiles = Extract<TimelineItem, { kind: 'files' }>;

const VISIBLE_FILES = 3;

/** 작업이 바꾼 파일의 요약입니다. 누르면 비교하고 되돌리는 화면을 엽니다. */
export function ChangesItem({ item: { runId, files, undone } }: { item: ChangedFiles }) {
  const { openRun } = useChatActions();
  const open = () => openRun(runId, 'changes');
  const visible = files.length > VISIBLE_FILES + 1 ? files.slice(0, VISIBLE_FILES) : files;
  return (
    <List variant="card" aria-label={tr('바뀐 파일', 'Changed files')}>
      {visible.map(({ path, change, additions, deletions }) => (
        <ListItem
          key={path}
          title={<span className="wrap-anywhere">{path}</span>}
          description={undone.includes(path) ? tr('되돌렸어요', 'Undone') : changeLabels[change]}
          meta={[additions > 0 && `+${additions}`, deletions > 0 && `−${deletions}`]
            .filter(Boolean)
            .join(' ')}
          chevron
          onSelect={open}
        />
      ))}
      {visible.length < files.length && (
        <ListItem
          title={tr(
            `바뀐 파일 ${files.length}개 모두 보기`,
            `View all ${files.length} changed files`,
          )}
          chevron
          onSelect={open}
        />
      )}
    </List>
  );
}
