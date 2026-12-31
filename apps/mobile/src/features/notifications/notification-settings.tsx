import { Banner, Button, Switch, TextField } from '@tethercat/ui';
import { appName } from '../../lib/app-name.js';
import { usePlatform } from '../../lib/platform-context.js';
import { type Pc, usePcName, usePcs } from '../pcs/index.js';
import { useNotifications } from './notifications-context.js';
import type { NotificationProblem } from './pc-registration.js';
import { t } from '../../messages/index.js';

const kinds = [
  {
    id: 'attention',
    label: t('notifications.needs-your-approval'),
    description: t('notifications.when-waiting-for-approval-answer'),
  },
  { id: 'done', label: t('notifications.task-finished'), description: undefined },
  { id: 'failed', label: t('notifications.task-failed'), description: undefined },
] as const;

/** 설정 화면의 알림 부분입니다. */
export function NotificationSettings() {
  const [{ permission, preferences, problems }, center] = useNotifications();
  const { pcs } = usePcs();
  const { openSettings } = usePlatform().notifications;

  if (permission === undefined) return null;
  const { quietHours } = preferences;
  const isOn = preferences.isEnabled && permission === 'granted';

  return (
    <section aria-label={t('notifications.notifications')} className="flex flex-col gap-3">
      <h2 className="text-label font-bold text-text-muted">{t('notifications.notifications')}</h2>
      {permission === 'unavailable' && (
        <p className="text-label text-text-muted">
          {t('notifications.this-app-cant-receive-notifications')}
        </p>
      )}
      {permission === 'denied' && (
        <Banner
          tone="accent"
          title={t('notifications.notifications-are-off')}
          action={
            openSettings && (
              <Button size="sm" variant="secondary" onClick={openSettings}>
                {t('notifications.open-settings')}
              </Button>
            )
          }
        >
          {openSettings
            ? t('notifications.allow-notifications-in-your-phones')
            : t('notifications.on-your-i-phone-open', { appName })}
        </Banner>
      )}
      {!isOn && (permission === 'prompt' || permission === 'granted') && (
        <>
          <p className="text-label text-text-muted">
            {t('notifications.even-when-app-is-closed-youll')}
          </p>
          <Button variant="secondary" onClick={() => void center.enable()}>
            {t('notifications.turn-on-notifications')}
          </Button>
        </>
      )}
      {isOn && (
        <>
          {pcs.map((pc) => {
            const problem = problems[pc.id];
            return (
              problem && (
                <ProblemBanner key={pc.id} pc={pc} problem={problem} isOnly={pcs.length === 1} />
              )
            );
          })}
          <Switch
            label={t('notifications.receive-notifications')}
            checked
            onCheckedChange={(isEnabled) => center.change({ isEnabled })}
          />
          {kinds.map(({ id, label, description }) => (
            <Switch
              key={id}
              label={label}
              checked={preferences[id]}
              onCheckedChange={(checked) => center.change({ [id]: checked })}
              {...(description !== undefined && { description })}
            />
          ))}
          <Switch
            label={t('notifications.quiet-hours')}
            description={t('notifications.no-notifications-during-this-time')}
            checked={quietHours.isEnabled}
            onCheckedChange={(isEnabled) =>
              center.change({ quietHours: { ...quietHours, isEnabled } })
            }
          />
          {quietHours.isEnabled && (
            <div className="grid grid-cols-2 gap-3">
              {(['start', 'end'] as const).map((edge) => (
                <TextField
                  key={edge}
                  type="time"
                  label={edge === 'start' ? t('notifications.from') : t('notifications.to')}
                  value={toTime(quietHours[edge])}
                  onChange={({ target }) => {
                    const minutes = toMinutes(target.value);
                    // 지우는 중에는 빈 값이 옵니다.
                    if (minutes === undefined) return;
                    center.change({ quietHours: { ...quietHours, [edge]: minutes } });
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

const reasons: Record<NotificationProblem, string> = {
  relay: t('notifications.relay-server-isnt-set-up'),
  failed: t('notifications.check-your-internet-connection'),
  conflict: t('notifications.it-uses-different-relay-server'),
};

function ProblemBanner({
  pc,
  problem,
  isOnly,
}: {
  pc: Pc;
  problem: NotificationProblem;
  isOnly: boolean;
}) {
  const name = usePcName(pc);
  return (
    <Banner
      tone="accent"
      title={
        isOnly
          ? t('notifications.notifications-arent-available-yet')
          : t('notifications.cant-receive-notifications-from-name', { name })
      }
    >
      {reasons[problem]}
    </Banner>
  );
}

const toTime = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, '0')).join(':');

function toMinutes(time: string): number | undefined {
  const [, hour, minute] = /^(\d{2}):(\d{2})/.exec(time) ?? [];
  return hour === undefined ? undefined : Number(hour) * 60 + Number(minute);
}
