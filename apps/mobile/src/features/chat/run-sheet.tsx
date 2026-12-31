import { describeRun, RunDetails, type RunTab } from '@tethercat/chat';
import { tr } from '@tethercat/i18n';
import type { RoomState } from '@tethercat/protocol';
import { Sheet, SheetContent } from '@tethercat/ui';
import { useBack } from '../../lib/back-stack.js';

export interface RunSheetProps {
  room: RoomState;
  opened: { id: string; tab: RunTab } | undefined;
  isOnline: boolean;
  /** 방이 작업 중이면 파일을 되돌릴 수 없습니다. */
  isActive: boolean;
  onClose: () => void;
}

/** 작업 상세를 시트로 엽니다. */
export function RunSheet({ room, opened, isOnline, isActive, onClose }: RunSheetProps) {
  const run = opened && room.runs[opened.id];
  useBack(run !== undefined, onClose);
  return (
    <Sheet open={run !== undefined} onOpenChange={(open) => !open && onClose()}>
      {run && opened && (
        <SheetContent
          title={tr('작업 상세', 'Task details')}
          description={describeRun(run, isOnline)}
          closeLabel={tr('닫기', 'Close')}
        >
          <RunDetails
            run={run}
            items={room.items}
            tab={opened.tab}
            isOnline={isOnline}
            canUndo={isOnline && !isActive}
          />
        </SheetContent>
      )}
    </Sheet>
  );
}
