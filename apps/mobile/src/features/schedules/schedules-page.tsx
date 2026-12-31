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
import { tr } from '@tethercat/i18n';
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
          label={tr('예약 닫기', 'Close schedules')}
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={onClose}
        />
        <h1 className="flex-1 text-title font-bold">{tr('예약', 'Schedules')}</h1>
        <IconButton
          label={tr('예약 만들기', 'Create schedule')}
          icon={<PlusIcon weight="bold" />}
          onClick={create}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {!isOnline && (
          <Banner
            tone="accent"
            title={tr(
              'PC와 연결되지 않아 바꿀 수 없어요',
              'Can’t change this while your PC isn’t connected',
            )}
          >
            {tr('저장된 내용을 보여 주고 있어요.', 'Showing what was saved.')}
          </Banner>
        )}
        {schedules.length === 0 ? (
          <EmptyState
            title={tr('예약한 작업이 없어요', 'No scheduled tasks')}
            description={tr(
              "PC가 켜져 있으면 정한 시각에 작업하고 결과를 알려 줘요. 채팅에서 '매일 아침 8시에 일정 알려 줘'라고 해도 돼요.",
              'If your PC is on, it works at the time you set and tells you the result. You can also just ask in a chat: “Tell me my schedule every morning at 8”.',
            )}
            action={<Button onClick={create}>{tr('예약 만들기', 'Create schedule')}</Button>}
          />
        ) : (
          <>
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
                  onSelect={() => setOpenedId(schedule.id)}
                  {...(schedule.stopped && {
                    trailing: <Badge tone="danger">{tr('멈춤', 'Paused')}</Badge>,
                  })}
                  {...(schedule.lastRun?.status === 'running' && {
                    trailing: <Badge tone="primary">{tr('진행 중', 'In progress')}</Badge>,
                  })}
                />
              ))}
            </List>
            <p className="px-1 text-caption text-text-muted">
              {tr(
                'PC가 꺼져 있거나 절전 중이면 실행하지 못해요. PC의 설정에서 예약을 위해 절전하지 않게 할 수 있어요. 노트북은 덮개를 닫으면 멈출 수 있어요.',
                'Schedules don’t run while your PC is off or asleep. You can keep the PC awake for schedules in its settings. A laptop may stop when the lid is closed.',
              )}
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
            title={editing.isNew ? tr('새 예약', 'New schedule') : tr('예약 수정', 'Edit schedule')}
            closeLabel={tr('닫기', 'Close')}
          >
            <ScheduleForm
              key={editing.draft.id}
              initial={editing.draft}
              now={editing.openedAt}
              workspaces={snapshot?.workspaces ?? []}
              connectors={snapshot?.connectors ?? []}
              isOnline={isOnline}
              deviceName={tr('이 폰', 'this phone')}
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
