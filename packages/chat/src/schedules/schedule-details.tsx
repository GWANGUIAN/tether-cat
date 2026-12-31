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
import { t } from '../messages/index.js';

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
        <Banner tone="danger" title={t('schedules.paused-after-repeated-failures')}>
          {[
            schedule.lastRun?.message ?? t('schedules.check-reason-in-run-history'),
            t('schedules.fix-it-then-turn'),
          ].join(' ')}
        </Banner>
      )}
      <Switch
        label={t('schedules.turn-on-schedule')}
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
      <List aria-label={t('schedules.schedule-actions')}>
        <ListItem
          title={t('schedules.run-now')}
          leading={<PlayIcon aria-hidden className="size-6" />}
          disabled={disabled || schedule.lastRun?.status === 'running'}
          {...(schedule.lastRun?.status === 'running' && {
            description: t('schedules.running'),
          })}
          onSelect={() => void run(() => client.runSchedule(schedule.id), t('schedules.started'))}
        />
        {snapshot?.rooms.some(({ id }) => id === schedule.roomId) && (
          <ListItem
            title={t('schedules.open-result-chat')}
            leading={<ChatCircleIcon aria-hidden className="size-6" />}
            onSelect={() => {
              if (schedule.roomId !== undefined) onOpenRoom(schedule.roomId);
            }}
          />
        )}
        <ListItem
          title={t('schedules.run-history')}
          leading={<ClockCounterClockwiseIcon aria-hidden className="size-6" />}
          onSelect={onShowHistory}
        />
        <ListItem
          title={t('schedules.edit')}
          leading={<PencilSimpleIcon aria-hidden className="size-6" />}
          onSelect={onEdit}
        />
        <ListItem
          title={<span className="text-danger-strong">{t('schedules.delete')}</span>}
          leading={<TrashIcon aria-hidden className="size-6 text-danger-strong" />}
          disabled={disabled}
          onSelect={() => onDeletingChange(true)}
        />
      </List>
      <AlertDialog open={isDeleting} onOpenChange={onDeletingChange}>
        <AlertDialogContent
          title={t('schedules.delete-this-schedule')}
          description={t('schedules.it-wont-run-again')}
          cancelLabel={t('schedules.cancel')}
          actionLabel={t('schedules.delete')}
          tone="danger"
          onAction={() =>
            void run(() => client.deleteSchedule(schedule.id), t('schedules.deleted'))
          }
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
    { label: t('schedules.when'), value: describeTiming(timing) },
    { label: t('schedules.time-zone'), value: timeZone },
    ...(workspaceId === undefined
      ? []
      : [{ label: t('schedules.folder'), value: folder ?? t('schedules.removed-folder') }]),
    ...(connectors.length === 0
      ? []
      : [
          {
            label: t('schedules.connectors'),
            value: connectors.map(({ name }) => name).join(', '),
          },
        ]),
    {
      label: t('schedules.if-missed'),
      value: missed === 'skip' ? t('schedules.skip-and-notify') : t('schedules.run-late'),
    },
  ];
}
