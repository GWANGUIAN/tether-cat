import {
  BrainIcon,
  CaretDownIcon,
  DotsThreeCircleIcon,
  FileTextIcon,
  GlobeSimpleIcon,
  MagnifyingGlassIcon,
  PlugsIcon,
  RobotIcon,
  TerminalWindowIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { cn } from '../../lib/cn.js';
import { Spinner } from '../spinner.js';

export type TimelineStepKind =
  'think' | 'browser' | 'file' | 'command' | 'connector' | 'web' | 'agent' | 'other';

export type TimelineStatus = 'running' | 'done' | 'failed';

export type TimelineItem =
  | {
      type: 'step';
      id: string;
      kind: TimelineStepKind;
      label: string;
      detail?: string;
      status: TimelineStatus;
      /** 하위 에이전트처럼 이 단계 안에서 한 일입니다. */
      children?: readonly TimelineItem[];
    }
  | {
      /** 비슷한 단계를 접어 묶은 것입니다. 예: "준비", "50단계" */
      type: 'group';
      id: string;
      label: string;
      meta?: string;
      status: TimelineStatus;
      defaultOpen?: boolean;
      children: readonly TimelineItem[];
    }
  | {
      /** 작업 중간에 에이전트가 남긴 글입니다. */
      type: 'report';
      id: string;
      content: ReactNode;
    };

export interface RunTimelineProps {
  label: string;
  items: readonly TimelineItem[];
  /** 아이콘으로만 구분되는 상태를 글로 알립니다. */
  statusLabels: Record<TimelineStatus, string>;
  className?: string;
}

export function RunTimeline({ label, items, statusLabels, className }: RunTimelineProps) {
  return (
    <ol aria-label={label} className={cn('flex min-w-0 flex-col', className)}>
      <Items items={items} statusLabels={statusLabels} />
    </ol>
  );
}

type StatusLabels = RunTimelineProps['statusLabels'];

function Items({
  items,
  statusLabels,
}: {
  items: readonly TimelineItem[];
  statusLabels: StatusLabels;
}) {
  return items.map((item) => {
    switch (item.type) {
      case 'step':
        return <Step key={item.id} item={item} statusLabels={statusLabels} />;
      case 'group':
        return <Group key={item.id} item={item} statusLabels={statusLabels} />;
      case 'report':
        return (
          <Row key={item.id} mark={<span className="size-2.5 rounded-full bg-text" />}>
            <div className="py-1.5 text-label text-text">{item.content}</div>
          </Row>
        );
    }
  });
}

/** 왼쪽 표시와 다음 단계로 이어지는 선입니다. */
function Row({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <li className="group/row relative flex min-w-0 gap-3">
      <span
        aria-hidden
        className="absolute top-[calc(0.5lh+18px)] -bottom-1 left-3 w-px bg-control/50 text-label group-last/row:hidden"
      />
      <span className="flex h-[calc(1lh+12px)] w-6 shrink-0 items-center justify-center text-label">
        {mark}
      </span>
      <div className="min-w-0 flex-1 pb-1">{children}</div>
    </li>
  );
}

const iconByKind = {
  think: BrainIcon,
  browser: GlobeSimpleIcon,
  file: FileTextIcon,
  command: TerminalWindowIcon,
  connector: PlugsIcon,
  web: MagnifyingGlassIcon,
  agent: RobotIcon,
  other: DotsThreeCircleIcon,
} satisfies Record<TimelineStepKind, unknown>;

function StatusMark({ status, icon }: { status: TimelineStatus; icon: ReactNode }) {
  if (status === 'running') return <Spinner size="sm" className="text-primary-strong" />;
  if (status === 'failed') {
    return <WarningCircleIcon weight="fill" aria-hidden className="size-5 text-danger" />;
  }
  return icon;
}

function StatusText({ status, labels }: { status: TimelineStatus; labels: StatusLabels }) {
  if (status === 'failed') {
    return <span className="ml-1.5 text-caption text-danger-strong">{labels.failed}</span>;
  }
  return <span className="sr-only">{labels[status]}</span>;
}

function Step({
  item,
  statusLabels,
}: {
  item: Extract<TimelineItem, { type: 'step' }>;
  statusLabels: StatusLabels;
}) {
  const Icon = iconByKind[item.kind];
  return (
    <Row
      mark={
        <StatusMark
          status={item.status}
          icon={<Icon aria-hidden className="size-4.5 text-text-muted" />}
        />
      }
    >
      <p
        className={cn(
          'py-1.5 text-label',
          item.status === 'running' ? 'font-semibold text-text' : 'text-text-muted',
        )}
      >
        {item.label} <StatusText status={item.status} labels={statusLabels} />
      </p>
      {item.detail !== undefined && (
        <p className="-mt-1 pb-1.5 text-caption text-text-muted">{item.detail}</p>
      )}
      {item.children !== undefined && item.children.length > 0 && (
        <ol className="flex flex-col">
          <Items items={item.children} statusLabels={statusLabels} />
        </ol>
      )}
    </Row>
  );
}

function Group({
  item,
  statusLabels,
}: {
  item: Extract<TimelineItem, { type: 'group' }>;
  statusLabels: StatusLabels;
}) {
  const [isOpen, setIsOpen] = useState(item.defaultOpen ?? false);
  return (
    <Row
      mark={
        <StatusMark
          status={item.status}
          icon={<span className="size-2 rounded-full bg-control" />}
        />
      }
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
        className="hit-area focus-ring -mx-2 flex items-center gap-2 rounded-sm px-2 py-1.5 text-left text-label -outline-offset-2"
      >
        <span className="min-w-0">
          <span className="font-medium">{item.label}</span>
          {item.meta !== undefined && (
            <span className="ml-1.5 text-caption text-text-muted tabular-nums">{item.meta}</span>
          )}{' '}
          <StatusText status={item.status} labels={statusLabels} />
        </span>
        <CaretDownIcon
          weight="bold"
          aria-hidden
          className={cn('size-3.5 shrink-0 text-text-muted', isOpen && 'rotate-180')}
        />
      </button>
      {isOpen && (
        <ol className="flex flex-col">
          <Items items={item.children} statusLabels={statusLabels} />
        </ol>
      )}
    </Row>
  );
}
