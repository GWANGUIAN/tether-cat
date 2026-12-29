import {
  ChatCircleIcon,
  ClockCounterClockwiseIcon,
  PencilSimpleIcon,
  PlayIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import { describeTiming, type ScheduleSummary, type Snapshot } from '@tethercat/protocol';
import {
  AlertDialog,
  AlertDialogContent,
  Banner,
  FactList,
  List,
  ListItem,
  Switch,
  useToast,
} from '@tethercat/ui';
import { useState } from 'react';
import { errorMessage } from '../errors.js';
import { describeNext } from './schedule-text.js';

export interface ScheduleDetailsProps {
  client: SyncClient;
  schedule: ScheduleSummary;
  snapshot: Snapshot | undefined;
  isOnline: boolean;
  /** 삭제를 묻는 창을 앱이 여닫습니다. 폰은 뒤로 가기로도 닫습니다. */
  isDeleting: boolean;
  onDeletingChange: (isDeleting: boolean) => void;
  onShowHistory: () => void;
  onEdit: () => void;
  onOpenRoom: (roomId: string) => void;
}

/** 예약 하나를 켜고 끄고, 지금 실행하고, 고치거나 지웁니다. */
export function ScheduleDetails({
  client,
  schedule,
  snapshot,
  isOnline,
  isDeleting,
  onDeletingChange,
  onShowHistory,
  onEdit,
  onOpenRoom,
}: ScheduleDetailsProps) {
  const [isBusy, setIsBusy] = useState(false);
  const toast = useToast();

  const run = async (work: () => Promise<void>, done?: string) => {
    setIsBusy(true);
    try {
      await work();
      // 화면 위쪽의 버튼을 오래 가리지 않게 합니다.
      if (done !== undefined) toast({ title: done, duration: 2000 });
    } catch (error) {
      toast({ title: errorMessage(error), tone: 'danger' });
    } finally {
      setIsBusy(false);
    }
  };
  const disabled = !isOnline || isBusy;

  return (
    <div className="flex flex-col gap-4 pb-2">
      {schedule.stopped && (
        <Banner tone="danger" title="연달아 실패해 멈췄어요">
          {schedule.lastRun?.message ?? '실행 기록에서 이유를 확인해 주세요.'} 고친 뒤 다시 켜
          주세요.
        </Banner>
      )}
      <Switch
        label="예약 켜기"
        description={describeNext(schedule)}
        checked={schedule.enabled}
        disabled={disabled}
        onCheckedChange={(enabled) =>
          void run(() => client.setScheduleEnabled(schedule.id, enabled))
        }
      />
      <FactList facts={facts(schedule, snapshot)} />
      <p className="squircle rounded-card bg-surface p-4 text-label whitespace-pre-wrap">
        {schedule.prompt}
      </p>
      <List aria-label="예약으로 할 일">
        <ListItem
          title="지금 실행"
          leading={<PlayIcon aria-hidden className="size-6" />}
          disabled={disabled || schedule.lastRun?.status === 'running'}
          {...(schedule.lastRun?.status === 'running' && {
            description: '실행하고 있어요',
          })}
          onSelect={() => void run(() => client.runSchedule(schedule.id), '실행을 시작했어요')}
        />
        {snapshot?.rooms.some(({ id }) => id === schedule.roomId) && (
          <ListItem
            title="결과 채팅 열기"
            leading={<ChatCircleIcon aria-hidden className="size-6" />}
            onSelect={() => {
              if (schedule.roomId !== undefined) onOpenRoom(schedule.roomId);
            }}
          />
        )}
        <ListItem
          title="실행 기록"
          leading={<ClockCounterClockwiseIcon aria-hidden className="size-6" />}
          onSelect={onShowHistory}
        />
        <ListItem
          title="수정"
          leading={<PencilSimpleIcon aria-hidden className="size-6" />}
          onSelect={onEdit}
        />
        <ListItem
          title={<span className="text-danger-strong">삭제</span>}
          leading={<TrashIcon aria-hidden className="size-6 text-danger-strong" />}
          disabled={disabled}
          onSelect={() => onDeletingChange(true)}
        />
      </List>
      <AlertDialog open={isDeleting} onOpenChange={onDeletingChange}>
        <AlertDialogContent
          title="이 예약을 삭제할까요?"
          description="더 실행하지 않고 실행 기록도 지워요. 결과가 있는 채팅은 그대로 남아요."
          cancelLabel="취소"
          actionLabel="삭제"
          tone="danger"
          onAction={() => void run(() => client.deleteSchedule(schedule.id), '삭제했어요')}
        />
      </AlertDialog>
    </div>
  );
}

function facts(schedule: ScheduleSummary, snapshot: Snapshot | undefined) {
  const { timing, timeZone, workspaceId, connectorIds, missed } = schedule;
  const folder = snapshot?.workspaces.find(({ id }) => id === workspaceId)?.name;
  const connectors = (snapshot?.connectors ?? []).filter(({ id }) => connectorIds.includes(id));
  return [
    { label: '언제', value: describeTiming(timing) },
    { label: '시간대', value: timeZone },
    ...(workspaceId === undefined ? [] : [{ label: '폴더', value: folder ?? '해제한 폴더' }]),
    ...(connectors.length === 0
      ? []
      : [{ label: '연동', value: connectors.map(({ name }) => name).join(', ') }]),
    { label: '놓쳤을 때', value: missed === 'skip' ? '건너뛰고 알림' : '늦게라도 실행' },
  ];
}
