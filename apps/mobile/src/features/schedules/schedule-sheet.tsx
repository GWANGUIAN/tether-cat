import { ScheduleDetails, ScheduleHistory } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import type { ScheduleSummary, Snapshot } from '@tethercat/protocol';
import { Sheet, SheetContent } from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { t } from '../../messages/index.js';

export interface ScheduleSheetProps {
  client: SyncClient;
  /** 있으면 열립니다. */
  schedule: ScheduleSummary | undefined;
  snapshot: Snapshot | undefined;
  isOnline: boolean;
  onEdit: (schedule: ScheduleSummary) => void;
  onOpenRoom: (roomId: string) => void;
  onClose: () => void;
}

/** 예약 하나를 켜고 끄고, 지금 실행하고, 기록을 보고, 고치거나 지웁니다. */
export function ScheduleSheet({
  client,
  schedule,
  snapshot,
  isOnline,
  onEdit,
  onOpenRoom,
  onClose,
}: ScheduleSheetProps) {
  const [isHistory, setIsHistory] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const close = () => {
    setIsHistory(false);
    setIsDeleting(false);
    onClose();
  };
  useBack(schedule !== undefined, close);
  useBack(isHistory, () => setIsHistory(false));
  useBack(isDeleting, () => setIsDeleting(false));

  return (
    <Sheet open={schedule !== undefined} onOpenChange={(open) => !open && close()}>
      {schedule && (
        <SheetContent
          title={isHistory ? t('schedules.run-history') : schedule.name}
          closeLabel={t('schedules.close')}
        >
          {isHistory ? (
            // 보고 있는 동안 실행이 시작되거나 끝나면 다시 읽습니다.
            <ScheduleHistory
              key={`${schedule.lastRun?.id ?? ''}:${schedule.lastRun?.status ?? ''}`}
              client={client}
              schedule={schedule}
            />
          ) : (
            <ScheduleDetails
              client={client}
              schedule={schedule}
              snapshot={snapshot}
              isOnline={isOnline}
              isDeleting={isDeleting}
              onDeletingChange={setIsDeleting}
              onShowHistory={() => setIsHistory(true)}
              onEdit={() => {
                close();
                onEdit(schedule);
              }}
              onOpenRoom={(roomId) => {
                close();
                onOpenRoom(roomId);
              }}
            />
          )}
        </SheetContent>
      )}
    </Sheet>
  );
}
