import { changeLabels, diffLabels, omittedLabels } from '@tethercat/chat';
import type { FileDiff as Diff } from '@tethercat/protocol';
import { DiffView } from '@tethercat/ui';

/** 파일 하나가 어떻게 바뀌는지 보여 줍니다. */
export function FileDiff({ diff, note }: { diff: Diff; note?: string | undefined }) {
  const { path, change, additions, deletions, hunks, omitted } = diff;
  return (
    <DiffView
      path={path}
      change={change}
      changeLabel={changeLabels[change]}
      additions={additions}
      deletions={deletions}
      hunks={hunks}
      labels={diffLabels}
      note={note ?? (omitted && omittedLabels[omitted])}
    />
  );
}
