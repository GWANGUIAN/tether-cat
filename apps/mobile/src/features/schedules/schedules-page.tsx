import { ArrowLeftIcon, PlusIcon } from '@phosphor-icons/react';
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
  useToast,
} from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { useSynced } from '../../lib/online.js';
import { phoneTimeZone } from '../../lib/time-zone.js';
import { newDraft, type ScheduleDraft, toDraft } from './schedule-draft.js';
import { ScheduleForm } from './schedule-form.js';
import { ScheduleSheet } from './schedule-sheet.js';
import { describeNext } from './schedule-text.js';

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
  const toast = useToast();
  const [openedId, setOpenedId] = useState<string>();
  const [editing, setEditing] = useState<Editing>();
  useBack(true, onClose);
  useBack(editing !== undefined, () => setEditing(undefined));

  const schedules = (snapshot?.schedules ?? []).toSorted(
    (a, b) => (a.nextRunAt ?? Infinity) - (b.nextRunAt ?? Infinity) || a.name.localeCompare(b.name),
  );
  const create = () => {
    const now = Date.now();
    setEditing({ draft: newDraft(now, phoneTimeZone()), isNew: true, openedAt: now });
  };
  const edit = (schedule: ScheduleSummary) => {
    const now = Date.now();
    setEditing({ draft: toDraft(schedule, now), isNew: false, openedAt: now });
  };

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-1 px-2 py-2">
        <IconButton label="예약 닫기" icon={<ArrowLeftIcon weight="bold" />} onClick={onClose} />
        <h1 className="flex-1 text-title font-bold">예약</h1>
        <IconButton label="예약 만들기" icon={<PlusIcon weight="bold" />} onClick={create} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {!isOnline && (
          <Banner tone="accent" title="PC와 연결되지 않아 바꿀 수 없어요">
            저장된 내용을 보여 주고 있어요.
          </Banner>
        )}
        {schedules.length === 0 ? (
          <EmptyState
            title="예약한 작업이 없어요"
            description="PC가 켜져 있으면 정한 시각에 작업하고 결과를 알려 줘요. 채팅에서 '매일 아침 8시에 일정 알려 줘'라고 해도 돼요."
            action={<Button onClick={create}>예약 만들기</Button>}
          />
        ) : (
          <>
            <List variant="card" aria-label="예약 목록">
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
                  {...(schedule.stopped && { trailing: <Badge tone="danger">멈춤</Badge> })}
                  {...(schedule.lastRun?.status === 'running' && {
                    trailing: <Badge tone="primary">진행 중</Badge>,
                  })}
                />
              ))}
            </List>
            <p className="px-1 text-caption text-text-muted">
              PC가 꺼져 있거나 절전 중이면 실행하지 못해요. PC의 설정에서 예약을 위해 절전하지 않게
              할 수 있어요.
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
          <SheetContent title={editing.isNew ? '새 예약' : '예약 수정'} closeLabel="닫기">
            <ScheduleForm
              key={editing.draft.id}
              initial={editing.draft}
              now={editing.openedAt}
              workspaces={snapshot?.workspaces ?? []}
              connectors={snapshot?.connectors ?? []}
              isOnline={isOnline}
              onSave={async (schedule) => {
                await client.saveSchedule(schedule);
                setEditing(undefined);
                toast({ title: '예약을 저장했어요' });
              }}
            />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}
