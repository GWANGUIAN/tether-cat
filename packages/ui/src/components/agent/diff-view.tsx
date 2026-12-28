import { FileDashedIcon, FileMinusIcon, FilePlusIcon, FileTextIcon } from '@phosphor-icons/react';
import { cn } from '../../lib/cn.js';
import type { Tone } from '../../lib/variants.js';
import { Badge } from '../badge.js';
import { cardClass } from '../card-style.js';
import { ShowMoreButton, useShowMore, type ShowMoreLabels } from '../show-more.js';

export type FileChangeKind = 'added' | 'modified' | 'deleted' | 'renamed';

export interface DiffLine {
  kind: 'context' | 'added' | 'removed';
  /** 지운 줄은 이전 파일의, 나머지는 새 파일의 줄 번호입니다. */
  number: number;
  text: string;
}

export interface DiffViewProps {
  path: string;
  change: FileChangeKind;
  changeLabel: string;
  additions: number;
  deletions: number;
  /** 떨어져 있는 부분마다 하나씩입니다. 없으면 파일 이름만 보입니다. */
  hunks?: readonly { lines: readonly DiffLine[] }[];
  /** 내용을 모두 보여 주지 못한 이유나 되돌린 파일이라는 안내입니다. */
  note?: string | undefined;
  labels: ShowMoreLabels;
  className?: string;
}

const changeStyle = {
  added: { Icon: FilePlusIcon, tone: 'success' },
  modified: { Icon: FileTextIcon, tone: 'primary' },
  deleted: { Icon: FileMinusIcon, tone: 'danger' },
  renamed: { Icon: FileDashedIcon, tone: 'neutral' },
} satisfies Record<FileChangeKind, { Icon: unknown; tone: Tone }>;

const lineStyle: Record<DiffLine['kind'], { sign: string; className: string }> = {
  context: { sign: ' ', className: '' },
  added: { sign: '+', className: 'bg-success-soft' },
  removed: { sign: '−', className: 'bg-danger-soft' },
};

export function DiffView({
  path,
  change,
  changeLabel,
  additions,
  deletions,
  hunks = [],
  note,
  labels,
  className,
}: DiffViewProps) {
  const { Icon, tone } = changeStyle[change];
  const lines = hunks.flatMap((hunk, hunkIndex) =>
    hunk.lines.map((line, index) => ({
      ...line,
      key: `${String(hunkIndex)}-${String(index)}`,
      isHunkStart: hunkIndex > 0 && index === 0,
    })),
  );
  const { visible, toggle } = useShowMore(lines, 40);
  const { folder, name } = splitPath(path);
  return (
    <section className={cn(cardClass, 'overflow-hidden p-0', className)}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
        <Icon weight="fill" aria-hidden className="size-5 shrink-0 text-text-muted" />
        <p className="min-w-0 flex-1 basis-40 text-label">
          <span className="font-semibold">{name}</span>
          {folder !== '' && <span className="block text-caption text-text-muted">{folder}</span>}
        </p>
        <span className="flex items-center gap-2 text-caption font-semibold tabular-nums">
          {additions > 0 && <span className="text-success-strong">+{additions}</span>}
          {deletions > 0 && <span className="text-danger-strong">−{deletions}</span>}
          <Badge tone={tone}>{changeLabel}</Badge>
        </span>
      </div>
      {note !== undefined && <p className="px-4 pb-3 text-caption text-text-muted">{note}</p>}
      {visible.length > 0 && (
        <div className="bg-bg/60 py-1.5 font-mono text-caption">
          {visible.map((line) => (
            <div
              key={line.key}
              className={cn(
                'grid grid-cols-[minmax(2.5rem,auto)_1rem_minmax(0,1fr)] px-2',
                lineStyle[line.kind].className,
                line.isHunkStart && 'mt-3',
              )}
            >
              <span aria-hidden className="pr-2 text-right text-text-muted select-none">
                {line.number}
              </span>
              <span className="select-none">{lineStyle[line.kind].sign}</span>
              <code className="min-w-0 font-mono whitespace-pre-wrap">{line.text}</code>
            </div>
          ))}
        </div>
      )}
      {toggle && <ShowMoreButton {...toggle} labels={labels} className="rounded-none" />}
    </section>
  );
}

function splitPath(path: string): { folder: string; name: string } {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return { folder: path.slice(0, Math.max(index, 0)), name: path.slice(index + 1) };
}
