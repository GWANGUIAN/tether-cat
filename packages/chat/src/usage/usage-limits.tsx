import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { UsageLimit } from '@tethercat/protocol';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { formatResetTime } from './format-reset-time.js';
import { UsageMeter } from './usage-meter.js';

const labels: Record<UsageLimit['kind'], string> = {
  five_hour: tr('5시간 한도', '5-hour limit'),
  seven_day: tr('주간 한도', 'Weekly limit'),
};

/** Claude 구독의 사용량입니다. 알 수 없으면 아무것도 보이지 않습니다. */
export function UsageLimits({ client }: { client: SyncClient }) {
  const { synced } = useSyncExternalStore(client.subscribe, client.getState);
  const [limits, setLimits] = useState<readonly UsageLimit[]>([]);
  useEffect(() => {
    if (!synced) return undefined;
    let isCurrent = true;
    client.readUsage().then(
      (next) => isCurrent && setLimits(next),
      // 예전 PC이거나 조회에 실패했습니다. 다른 기능과 관계없어 알리지 않습니다.
      () => isCurrent && setLimits([]),
    );
    return () => {
      isCurrent = false;
    };
  }, [client, synced]);
  if (limits.length === 0) return null;
  return (
    <section aria-labelledby="usage-title" className="flex flex-col gap-3">
      <h2 id="usage-title" className="text-label font-bold text-text-muted">
        {tr('Claude 사용량', 'Claude usage')}
      </h2>
      <div className="squircle flex flex-col gap-4 rounded-card bg-surface p-4">
        {limits.map(({ kind, percent, resetsAt }) => (
          <UsageMeter
            key={kind}
            label={labels[kind]}
            percent={percent}
            description={resetsAt === undefined ? undefined : formatResetTime(resetsAt)}
          />
        ))}
      </div>
    </section>
  );
}
