import { errorMessage } from '../errors.js';
import type { SyncClient } from '@tethercat/client';
import { describeMoment, type ScheduleRun, type ScheduleSummary } from '@tethercat/protocol';
import { Banner, List, ListItem, Spinner } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { runStatusLabels } from './schedule-text.js';
import { t } from '../messages/index.js';

export interface ScheduleHistoryProps {
  client: SyncClient;
  schedule: ScheduleSummary;
}

/** 최근 실행부터 결과와 실패하거나 건너뛴 이유를 보여 줍니다. */
export function ScheduleHistory({ client, schedule }: ScheduleHistoryProps) {
  const { id, timeZone } = schedule;
  const [runs, setRuns] = useState<ScheduleRun[]>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let isCurrent = true;
    client.readScheduleHistory(id).then(
      (next) => {
        if (!isCurrent) return;
        setRuns(next);
        setError(undefined);
      },
      (reason: unknown) => isCurrent && setError(errorMessage(reason)),
    );
    return () => {
      isCurrent = false;
    };
  }, [client, id]);

  if (error !== undefined) return <Banner tone="danger" role="alert" title={error} />;
  if (!runs) {
    return (
      <div className="grid place-items-center py-10">
        <Spinner label={t('schedules.loading-run-history')} />
      </div>
    );
  }
  if (runs.length === 0) {
    return <p className="pb-4 text-label text-text-muted">{t('schedules.it-hasnt-run-yet')}</p>;
  }
  return (
    <List aria-label={t('schedules.run-history')}>
      {runs.map(({ id: runId, dueAt, status, manual, message }) => (
        <ListItem
          key={runId}
          title={describeMoment(dueAt, timeZone)}
          meta={runStatusLabels[status]}
          {...((manual || message !== undefined) && {
            description: [manual && t('schedules.run-manually'), message]
              .filter(Boolean)
              .join(' · '),
          })}
        />
      ))}
    </List>
  );
}
