import { XIcon } from '@phosphor-icons/react';
import { describeRun, RunDetails, type RunTab } from '@tethercat/chat';
import { tr } from '@tethercat/i18n';
import type { RoomState } from '@tethercat/protocol';
import { IconButton } from '@tethercat/ui';

export interface OpenedRun {
  id: string;
  tab: RunTab;
  /** 같은 작업의 다른 탭을 눌러도 그 탭을 보여 주려고 셉니다. */
  count: number;
}

export interface RunPanelProps {
  room: RoomState;
  opened: OpenedRun | undefined;
  isOnline: boolean;
  /** 방이 작업 중이면 파일을 되돌릴 수 없습니다. */
  isActive: boolean;
  onClose: () => void;
}

/** 대화 옆에 여는 작업 상세입니다. 좁은 창에서는 대화 위에 겹칩니다. */
export function RunPanel({ room, opened, isOnline, isActive, onClose }: RunPanelProps) {
  const run = opened && room.runs[opened.id];
  if (!opened || !run) return null;
  return (
    <aside
      aria-label={tr('작업 상세', 'Task details')}
      className="flex w-90 shrink-0 flex-col border-l border-line bg-bg max-[1199px]:absolute max-[1199px]:inset-y-0 max-[1199px]:right-0 max-[1199px]:z-10 max-[1199px]:shadow-float"
    >
      <header className="flex h-13 shrink-0 items-center gap-2 pr-3 pl-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-label leading-snug font-bold">{tr('작업 상세', 'Task details')}</h2>
          <p className="text-caption leading-snug text-text-muted tabular-nums">
            {describeRun(run, isOnline)}
          </p>
        </div>
        <IconButton
          size="sm"
          label={tr('작업 상세 닫기', 'Close task details')}
          icon={<XIcon weight="bold" />}
          onClick={onClose}
        />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5">
        <RunDetails
          key={`${opened.id}:${String(opened.count)}`}
          run={run}
          items={room.items}
          tab={opened.tab}
          isOnline={isOnline}
          canUndo={isOnline && !isActive}
        />
      </div>
    </aside>
  );
}
