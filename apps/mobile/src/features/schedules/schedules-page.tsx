import { ArrowLeftIcon, PlusIcon } from '@phosphor-icons/react';
import {
  describeNext,
  deviceTimeZone,
  newDraft,
  type ScheduleDraft,
  ScheduleForm,
  toDraft,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { describeTiming, type ScheduleSummary } from '@tethercat/protocol';
import {
  Badge,
  Banner,
  Button,
  EmptyState,
  IconButton,
  List,
  ListItem,
  Sheet,
  SheetContent,
} from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { useSynced } from '../../lib/online.js';
import { ScheduleSheet } from './schedule-sheet.js';
import { t } from '../../messages/index.js';

export interface SchedulesPageProps {
  client: SyncClient;
  onOpenRoom: (roomId: string) => void;
  onClose: () => void;
}

interface Editing {
  draft: ScheduleDraft;
  isNew: boolean;
  openedAt: number;
}

/** 정해진 시각에 PC가 혼자 시작하는 작업의 목록입니다. */
export function SchedulesPage({ client, onOpenRoom, onClose }: SchedulesPageProps) {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const isOnline = useSynced(client);
  const [openedId, setOpenedId] = useState<string>();
  const [editing, setEditing] = useState<Editing>();
  useBack(true, onClose);
  useBack(editing !== undefined, () => setEditing(undefined));

  const schedules = (snapshot?.schedules ?? []).toSorted(
    (a, b) => (a.nextRunAt ?? Infinity) - (b.nextRunAt ?? Infinity) || a.name.localeCompare(b.name),
  );
  const create = () => {
    const now = Date.now();
    setEditing({ draft: newDraft(now, deviceTimeZone()), isNew: true, openedAt: now });
  };
  const edit = (schedule: ScheduleSummary) => {
    const now = Date.now();
    setEditing({ draft: toDraft(schedule, now), isNew: false, openedAt: now });
  };

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-1 px-2 py-2">
        <IconButton
          label={t('schedules.close-schedules')}
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={onClose}
        />
        <h1 className="flex-1 text-title font-bold">{t('schedules.schedules')}</h1>
        <IconButton
          label={t('schedules.create-schedule')}
          icon={<PlusIcon weight="bold" />}
          onClick={create}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {!isOnline && (
          <Banner tone="accent" title={t('schedules.cant-change-this-while')}>
            {t('schedules.showing-what-was-saved')}
          </Banner>
        )}
        {schedules.length === 0 ? (
          <EmptyState
            title={t('schedules.no-scheduled-tasks')}
            description={t('schedules.if-your-pc')}
            action={<Button onClick={create}>{t('schedules.create-schedule')}</Button>}
          />
        ) : (
          <>
            <List variant="card" aria-label={t('schedules.schedules-list')}>
              {schedules.map((schedule) => (
                <ListItem
                  key={schedule.id}
                  title={schedule.name}
                  description={
                    <>
                      {describeTiming(schedule.timing)}
                      <br />
                      {describeNext(schedule)}
                    </>
                  }
                  chevron
                  onSelect={() => setOpenedId(schedule.id)}
                  {...(schedule.stopped && {
                    trailing: <Badge tone="danger">{t('schedules.paused')}</Badge>,
                  })}
                  {...(schedule.lastRun?.status === 'running' && {
                    trailing: <Badge tone="primary">{t('schedules.in-progress')}</Badge>,
                  })}
                />
              ))}
            </List>
            <p className="px-1 text-caption text-text-muted">
              {t('schedules.schedules-dont-run-while')}
            </p>
          </>
        )}
      </div>
      <ScheduleSheet
        client={client}
        schedule={schedules.find(({ id }) => id === openedId)}
        snapshot={snapshot}
        isOnline={isOnline}
        onEdit={edit}
        onOpenRoom={onOpenRoom}
        onClose={() => setOpenedId(undefined)}
      />
      <Sheet open={editing !== undefined} onOpenChange={(open) => !open && setEditing(undefined)}>
        {editing && (
          <SheetContent
            title={editing.isNew ? t('schedules.new-schedule') : t('schedules.edit-schedule')}
            closeLabel={t('schedules.close')}
          >
            <ScheduleForm
              key={editing.draft.id}
              initial={editing.draft}
              now={editing.openedAt}
              workspaces={snapshot?.workspaces ?? []}
              connectors={snapshot?.connectors ?? []}
              pc={snapshot?.pc}
              isOnline={isOnline}
              deviceName={t('schedules.this-phone')}
              onSave={async (schedule) => {
                await client.saveSchedule(schedule);
                setEditing(undefined);
              }}
            />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}
