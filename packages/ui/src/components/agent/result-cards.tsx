import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  FileCodeIcon,
  FileIcon,
  FileImageIcon,
  FilePdfIcon,
  FileTextIcon,
  FileXlsIcon,
  FileZipIcon,
  InfoIcon,
  WarningCircleIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '../../lib/cn.js';
import { toHttpsUrl } from '../../lib/safe-url.js';
import { Avatar } from '../avatar.js';
import { Badge } from '../badge.js';
import { Button } from '../button.js';
import { cardClass } from '../card-style.js';
import type { CopyAction } from '../copy-button.js';
import type { OpenLink } from '../external-link.js';
import { List, ListItem } from '../list.js';
import { ShowMoreButton, useShowMore, type ShowMoreLabels } from '../show-more.js';
import { TableFrame } from '../table-frame.js';
import { FactList, type FactItem } from './fact-list.js';

function CardTitle({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-body font-bold">{children}</p>;
}

export type ReportStatus = 'success' | 'partial' | 'failed';

export interface ReportSection {
  heading?: string | undefined;
  /** 예: "접수 완료" */
  status?: string | undefined;
  facts: readonly FactItem[];
  notes?: readonly string[] | undefined;
}

export interface ReportCardProps {
  status: ReportStatus;
  statusLabel: string;
  /** 결론 한 줄입니다. */
  title: string;
  sections: readonly ReportSection[];
  /** 접힌 내용을 여닫는 버튼의 이름입니다. */
  labels: { more: string; less: string };
  copy?: CopyAction | undefined;
  /** 작업 상세처럼 전부 보여 주는 화면에서 켭니다. */
  defaultExpanded?: boolean;
  className?: string;
}

const reportStyle = {
  success: { Icon: CheckCircleIcon, icon: 'text-success', text: 'text-success-strong' },
  partial: { Icon: WarningIcon, icon: 'text-accent', text: 'text-accent-strong' },
  failed: { Icon: WarningCircleIcon, icon: 'text-danger', text: 'text-danger-strong' },
} satisfies Record<ReportStatus, unknown>;

/** 먼저 보여 줄 핵심 값의 수입니다. */
const keyFactCount = 5;

/** 결론과 핵심 값만 먼저 보여 주고 나머지는 접습니다. */
export function ReportCard({
  status,
  statusLabel,
  title,
  sections,
  labels,
  copy,
  defaultExpanded = false,
  className,
}: ReportCardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const { Icon, icon, text } = reportStyle[status];
  const summary = summarize(sections);
  const visible = isExpanded || summary === null ? sections : summary;

  return (
    <section className={cn(cardClass, className)}>
      <p className={cn('flex items-center gap-1.5 text-label font-semibold', text)}>
        <Icon weight="fill" aria-hidden className={cn('size-5 shrink-0', icon)} />
        {statusLabel}
      </p>
      <p className="mt-1 text-[1.125rem] leading-snug font-bold">{title}</p>
      <div className="mt-3 flex flex-col gap-4">
        {visible.map((section, index) => (
          // 결과는 한 번 만들어지면 순서가 바뀌지 않습니다.
          // oxlint-disable-next-line react/no-array-index-key
          <Section
            key={index}
            section={section}
            number={sections.length > 1 ? index + 1 : null}
            copy={copy}
          />
        ))}
      </div>
      {summary !== null && !defaultExpanded && (
        <Button
          variant="secondary"
          block
          className="mt-3"
          aria-expanded={isExpanded}
          onClick={() => {
            setIsExpanded(!isExpanded);
          }}
        >
          {isExpanded ? labels.less : labels.more}
        </Button>
      )}
    </section>
  );
}

/** 접을 것이 없으면 `null`입니다. */
function summarize(sections: readonly ReportSection[]): ReportSection[] | null {
  const [first, ...rest] = sections;
  if (first === undefined) return null;
  const hidesFacts = first.facts.length > keyFactCount;
  // 핵심 값이 없으면 설명이 곧 결과이므로 접지 않습니다.
  const hidesNotes = first.facts.length > 0 && (first.notes?.length ?? 0) > 0;
  if (rest.length === 0 && !hidesFacts && !hidesNotes) return null;
  return [
    {
      ...first,
      facts: first.facts.slice(0, keyFactCount),
      notes: hidesNotes ? undefined : first.notes,
    },
  ];
}

function Section({
  section,
  number,
  copy,
}: {
  section: ReportSection;
  number: number | null;
  copy: CopyAction | undefined;
}) {
  const { heading, status, facts, notes = [] } = section;
  return (
    <div className="min-w-0">
      {(heading !== undefined || status !== undefined) && (
        <div className="mb-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          {heading !== undefined && (
            <p className="font-bold">
              {number !== null && <span className="tabular-nums">{number}. </span>}
              {heading}
            </p>
          )}
          {status !== undefined && <Badge>{status}</Badge>}
        </div>
      )}
      {facts.length > 0 && <FactList facts={facts} copy={copy} />}
      {notes.length > 0 && (
        <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-label marker:text-control">
          {notes.map((note, index) => (
            // oxlint-disable-next-line react/no-array-index-key
            <li key={index}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface FactsCardProps {
  title?: string | undefined;
  facts: readonly FactItem[];
  labels: ShowMoreLabels;
  copy?: CopyAction | undefined;
  className?: string;
}

export function FactsCard({ title, facts, labels, copy, className }: FactsCardProps) {
  const { visible, toggle } = useShowMore(facts, 8);
  return (
    <section className={cn(cardClass, 'py-3', className)}>
      {title !== undefined && <CardTitle>{title}</CardTitle>}
      <FactList facts={visible} copy={copy} />
      {toggle && <ShowMoreButton {...toggle} labels={labels} />}
    </section>
  );
}

export interface DataTableProps {
  title?: string | undefined;
  /** 제목이 없을 때 화면 낭독기가 읽을 이름입니다. */
  label: string;
  columns: readonly { label: string; align?: 'start' | 'end' | undefined }[];
  rows: readonly (readonly string[])[];
  /** 추천처럼 눈에 띄어야 하는 행입니다. 색만으로 알리지 않도록 이름을 함께 붙입니다. */
  highlight?: { row: number; label: string } | undefined;
  labels: ShowMoreLabels;
  className?: string;
}

export function DataTable({
  title,
  label,
  columns,
  rows,
  highlight,
  labels,
  className,
}: DataTableProps) {
  const { visible, toggle } = useShowMore(rows, 8);
  const alignOf = (index: number) => (columns[index]?.align === 'end' ? 'text-right' : 'text-left');
  return (
    <section className={cn(cardClass, 'py-3', className)}>
      {title !== undefined && <CardTitle>{title}</CardTitle>}
      <TableFrame label={title ?? label} columnCount={columns.length}>
        <thead>
          <tr>
            {columns.map((column, index) =>
              // 비교표의 왼쪽 위처럼 빈 칸은 제목이 아닙니다.
              column.label === '' ? (
                // oxlint-disable-next-line react/no-array-index-key, jsx-a11y/control-has-associated-label
                <td key={index} />
              ) : (
                // oxlint-disable-next-line react/no-array-index-key
                <th key={index} scope="col" className={alignOf(index)}>
                  {column.label}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {visible.map((row, rowIndex) => {
            const isHighlighted = highlight?.row === rowIndex;
            return (
              // oxlint-disable-next-line react/no-array-index-key
              <tr key={rowIndex} className={cn(isHighlighted && '*:bg-primary-soft')}>
                {row.map((cell, index) =>
                  index === 0 ? (
                    // oxlint-disable-next-line react/no-array-index-key
                    <th key={index} scope="row" className={alignOf(index)}>
                      {cell}
                      {isHighlighted && (
                        <span className="block text-caption font-semibold text-primary-strong">
                          {highlight.label}
                        </span>
                      )}
                    </th>
                  ) : (
                    // oxlint-disable-next-line react/no-array-index-key
                    <td key={index} className={alignOf(index)}>
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            );
          })}
        </tbody>
      </TableFrame>
      {toggle && <ShowMoreButton {...toggle} labels={labels} />}
    </section>
  );
}

export type NoticeTone = 'info' | 'warning' | 'danger';

export interface NoticeCardProps {
  tone: NoticeTone;
  title: string;
  /** 문자열이나 `Markdown`입니다. */
  children?: ReactNode;
  className?: string;
}

const noticeStyle = {
  info: { Icon: InfoIcon, box: 'bg-primary-soft', icon: 'text-primary-strong' },
  warning: { Icon: WarningIcon, box: 'bg-accent-soft', icon: 'text-accent-strong' },
  danger: { Icon: WarningCircleIcon, box: 'bg-danger-soft', icon: 'text-danger-strong' },
} satisfies Record<NoticeTone, unknown>;

export function NoticeCard({ tone, title, children, className }: NoticeCardProps) {
  const { Icon, box, icon } = noticeStyle[tone];
  return (
    <section className={cn('squircle flex min-w-0 gap-2.5 rounded-card p-4', box, className)}>
      <span className="flex h-[1lh] shrink-0 items-center text-label">
        <Icon weight="fill" aria-hidden className={cn('size-5', icon)} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-label font-bold">{title}</p>
        {children !== undefined && children !== '' && (
          <div className="mt-0.5 text-label whitespace-pre-line">{children}</div>
        )}
      </div>
    </section>
  );
}

export interface FilesCardProps {
  label: string;
  files: readonly {
    id: string;
    name: string;
    mime: string;
    /** 예: "2.4MB" */
    description?: string;
  }[];
  onOpen: (id: string) => void;
  labels: ShowMoreLabels;
  className?: string;
}

/** 경로 대신 누를 수 있는 파일로 보여 줍니다. */
export function FilesCard({ label, files, onOpen, labels, className }: FilesCardProps) {
  const { visible, toggle } = useShowMore(files, 5);
  return (
    <section className={cn(cardClass, 'p-1.5', className)}>
      <List aria-label={label}>
        {visible.map((file) => (
          <ListItem
            key={file.id}
            title={file.name}
            leading={<Avatar alt="" tone="primary" fallback={<FileKindIcon mime={file.mime} />} />}
            onSelect={() => {
              onOpen(file.id);
            }}
            {...(file.description !== undefined && { description: file.description })}
          />
        ))}
      </List>
      {toggle && <ShowMoreButton {...toggle} labels={labels} />}
    </section>
  );
}

const fileIcons = {
  image: FileImageIcon,
  pdf: FilePdfIcon,
  sheet: FileXlsIcon,
  archive: FileZipIcon,
  code: FileCodeIcon,
  text: FileTextIcon,
  other: FileIcon,
};

function FileKindIcon({ mime }: { mime: string }) {
  const Icon = fileIcons[fileKind(mime)];
  return <Icon weight="fill" aria-hidden />;
}

function fileKind(mime: string): keyof typeof fileIcons {
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  if (/spreadsheet|excel|csv/.test(mime)) return 'sheet';
  if (/zip|compressed|x-tar/.test(mime)) return 'archive';
  if (/json|javascript|typescript|xml|html/.test(mime)) return 'code';
  return mime.startsWith('text/') ? 'text' : 'other';
}

export interface LinksCardProps {
  label: string;
  links: readonly { title: string; url: string; description?: string | undefined }[];
  onOpenLink?: OpenLink;
  labels: ShowMoreLabels;
  className?: string;
}

/** https가 아닌 주소는 누를 수 없는 글로 보입니다. */
export function LinksCard({ label, links, onOpenLink, labels, className }: LinksCardProps) {
  const { visible, toggle } = useShowMore(links, 5);
  return (
    <section className={cn(cardClass, 'p-1.5', className)}>
      <ul aria-label={label} className="flex flex-col">
        {visible.map((link, index) => (
          // oxlint-disable-next-line react/no-array-index-key
          <LinkRow key={index} link={link} onOpenLink={onOpenLink} />
        ))}
      </ul>
      {toggle && <ShowMoreButton {...toggle} labels={labels} />}
    </section>
  );
}

function LinkRow({
  link,
  onOpenLink,
}: {
  link: LinksCardProps['links'][number];
  onOpenLink: OpenLink | undefined;
}) {
  const hostId = useId();
  const url = toHttpsUrl(link.url);
  return (
    <li
      className={cn(
        'relative flex min-h-14 min-w-0 items-center gap-3 rounded-md px-3 py-2.5',
        url && 'pressable hover:bg-surface-strong',
      )}
    >
      <div className="min-w-0 flex-1">
        {url ? (
          <a
            href={url.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-describedby={hostId}
            className="font-medium outline-none after:absolute after:inset-0 after:rounded-md after:outline-2 after:-outline-offset-2 after:outline-transparent focus-visible:after:outline-focus"
            {...(onOpenLink && {
              onClick: (event) => {
                event.preventDefault();
                onOpenLink(url.href);
              },
            })}
          >
            {link.title}
          </a>
        ) : (
          <span className="font-medium">{link.title}</span>
        )}
        {link.description !== undefined && (
          <p className="text-caption text-text-muted">{link.description}</p>
        )}
        <p id={hostId} className="text-caption font-medium text-text-muted">
          {url?.host ?? link.url}
        </p>
      </div>
      {url && <ArrowSquareOutIcon aria-hidden className="size-4.5 shrink-0 text-text-muted" />}
    </li>
  );
}

export interface ChoiceChipsProps {
  prompt: string;
  options: readonly { id: string; label: string }[];
  onChoose: (id: string) => void;
  /** 이미 골랐거나 지난 제안입니다. */
  disabled?: boolean;
  className?: string;
}

export function ChoiceChips({
  prompt,
  options,
  onChoose,
  disabled = false,
  className,
}: ChoiceChipsProps) {
  const promptId = useId();
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <p id={promptId} className="px-1 text-label text-text-muted">
        {prompt}
      </p>
      <ul aria-labelledby={promptId} className="flex flex-wrap gap-2">
        {options.map((option) => (
          <li key={option.id} className="min-w-0">
            <Button
              variant="secondary"
              disabled={disabled}
              className="text-primary-strong"
              onClick={() => {
                onChoose(option.id);
              }}
            >
              {option.label}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
