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
import { tr } from '@tethercat/i18n';
import { describeTiming, type ScheduleSummary } from '@tethercat/protocol';
import { Badge, Button, Dialog, DialogContent, EmptyState, List, ListItem } from '@tethercat/ui';
import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';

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
      <p className="text-label text-text-muted">
        {tr(
          '정한 시각에 이 PC가 혼자 작업하고 결과를 알려 줍니다. PC가 꺼져 있거나 절전 중이면 실행하지 못하며, 설정에서 예약을 위해 절전하지 않게 할 수 있습니다.',
          'This PC works by itself at the time you set and tells you the result. It can’t run while the PC is off or asleep. You can keep the PC awake for schedules in Settings.',
        )}
      </p>
      {schedules.length === 0 ? (
        <EmptyState
          title={tr('예약한 작업이 없어요', 'No scheduled tasks')}
          description={tr(
            "채팅에서 '매일 아침 8시에 일정 알려 줘'라고 해도 돼요.",
            'You can also just ask in a chat: “Tell me my schedule every morning at 8”.',
          )}
        />
      ) : (
        <List variant="card" aria-label={tr('예약 목록', 'Schedules')}>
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
        {tr('예약 만들기', 'Create schedule')}
      </Button>
      <Dialog open={opened !== undefined} onOpenChange={(open) => !open && close()}>
        {opened && (
          <DialogContent
            title={view === 'history' ? tr('실행 기록', 'Run history') : opened.name}
            closeLabel={tr('닫기', 'Close')}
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
            title={editing.isNew ? tr('새 예약', 'New schedule') : tr('예약 수정', 'Edit schedule')}
            closeLabel={tr('닫기', 'Close')}
            {...guard}
          >
            <ScheduleForm
              key={editing.draft.id}
              initial={editing.draft}
              now={editing.openedAt}
              workspaces={snapshot?.workspaces ?? []}
              connectors={snapshot?.connectors ?? []}
              isOnline={synced}
              deviceName={tr('이 PC', 'this PC')}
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
    return <Badge tone="primary">{tr('진행 중', 'In progress')}</Badge>;
  return stopped ? <Badge tone="danger">{tr('멈춤', 'Paused')}</Badge> : undefined;
}
