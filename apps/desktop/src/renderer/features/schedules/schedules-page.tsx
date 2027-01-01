import { PlusIcon } from '@phosphor-icons/react';
import {
  describeNext,
  deviceTimeZone,
  newDraft,
  ScheduleDetails,
  type ScheduleDraft,
  ScheduleForm,
  ScheduleHistory,
  toDraft,
} from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { describeTiming, type ScheduleSummary } from '@tethercat/protocol';
import { Badge, Button, Dialog, DialogContent, EmptyState, List, ListItem } from '@tethercat/ui';
import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';
import { t } from '../../../messages/index.js';

export interface SchedulesPageProps {
  client: SyncClient;
  onOpenRoom: (roomId: string) => void;
}

/** 정해진 시각에 PC가 혼자 시작하는 작업의 목록입니다. */
export function SchedulesPage({ client, onOpenRoom }: SchedulesPageProps) {
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const guard = useUnsavedGuard();
  const [openedId, setOpenedId] = useState<string>();
  const [view, setView] = useState<'details' | 'history'>('details');
  const [isDeleting, setIsDeleting] = useState(false);
  const [editing, setEditing] = useState<{
    draft: ScheduleDraft;
    isNew: boolean;
    openedAt: number;
  }>();

  const schedules = (snapshot?.schedules ?? []).toSorted(
    (a, b) => (a.nextRunAt ?? Infinity) - (b.nextRunAt ?? Infinity) || a.name.localeCompare(b.name),
  );
  const opened = schedules.find(({ id }) => id === openedId);
  const close = () => {
    setOpenedId(undefined);
    setView('details');
    setIsDeleting(false);
  };
  const edit = (schedule?: ScheduleSummary) => {
    const now = Date.now();
    setEditing({
      draft: schedule ? toDraft(schedule, now) : newDraft(now, deviceTimeZone()),
      isNew: schedule === undefined,
      openedAt: now,
    });
  };

  return (
    <>
      <p className="text-label text-text-muted">{t('schedules.this-pc-works-by-itself')}</p>
      {schedules.length === 0 ? (
        <EmptyState
          title={t('schedules.no-scheduled-tasks')}
          description={t('schedules.you-can-also-just-ask')}
        />
      ) : (
        <List variant="card" aria-label={t('schedules.schedules')}>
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
              trailing={stateBadge(schedule)}
              onSelect={() => setOpenedId(schedule.id)}
            />
          ))}
        </List>
      )}
      <Button className="self-start" icon={<PlusIcon weight="bold" />} onClick={() => edit()}>
        {t('schedules.create-schedule')}
      </Button>
      <Dialog open={opened !== undefined} onOpenChange={(open) => !open && close()}>
        {opened && (
          <DialogContent
            title={view === 'history' ? t('schedules.run-history') : opened.name}
            closeLabel={t('schedules.close')}
          >
            {view === 'history' ? (
              // 보고 있는 동안 실행이 시작되거나 끝나면 다시 읽습니다.
              <ScheduleHistory
                key={`${opened.lastRun?.id ?? ''}:${opened.lastRun?.status ?? ''}`}
                client={client}
                schedule={opened}
              />
            ) : (
              <ScheduleDetails
                client={client}
                schedule={opened}
                snapshot={snapshot}
                isOnline={synced}
                isDeleting={isDeleting}
                onDeletingChange={setIsDeleting}
                onShowHistory={() => setView('history')}
                onEdit={() => {
                  close();
                  edit(opened);
                }}
                onOpenRoom={onOpenRoom}
              />
            )}
          </DialogContent>
        )}
      </Dialog>
      <Dialog open={editing !== undefined} onOpenChange={(open) => !open && setEditing(undefined)}>
        {editing && (
          <DialogContent
            title={editing.isNew ? t('schedules.new-schedule') : t('schedules.edit-schedule')}
            closeLabel={t('schedules.close')}
            {...guard}
          >
            <ScheduleForm
              key={editing.draft.id}
              initial={editing.draft}
              now={editing.openedAt}
              workspaces={snapshot?.workspaces ?? []}
              connectors={snapshot?.connectors ?? []}
              pc={snapshot?.pc}
              isOnline={synced}
              deviceName={t('schedules.this-pc')}
              onSave={async (schedule) => {
                await client.saveSchedule(schedule);
                setEditing(undefined);
              }}
            />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function stateBadge({ stopped, lastRun }: ScheduleSummary): ReactNode {
  if (lastRun?.status === 'running')
    return <Badge tone="primary">{t('schedules.in-progress')}</Badge>;
  return stopped ? <Badge tone="danger">{t('schedules.paused')}</Badge> : undefined;
}
