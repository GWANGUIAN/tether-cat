import { tr } from '@tethercat/protocol';
import { Banner, Button, Switch, TextField } from '@tethercat/ui';
import { appName } from '../../lib/app-name.js';
import { usePlatform } from '../../lib/platform-context.js';
import { type Pc, usePcName, usePcs } from '../pcs/index.js';
import { useNotifications } from './notifications-context.js';
import type { NotificationProblem } from './pc-registration.js';

const kinds = [
  {
    id: 'attention',
    label: tr('확인 필요', 'Needs your approval'),
    description: tr(
      '승인, 질문, 로그인을 기다릴 때',
      'When waiting for an approval, answer or sign-in',
    ),
  },
  { id: 'done', label: tr('작업 완료', 'Task finished'), description: undefined },
  { id: 'failed', label: tr('작업 실패', 'Task failed'), description: undefined },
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
    <section aria-label={tr('알림', 'Notifications')} className="flex flex-col gap-3">
      <h2 className="text-label font-bold text-text-muted">{tr('알림', 'Notifications')}</h2>
      {permission === 'unavailable' && (
        <p className="text-label text-text-muted">
          {tr('이 앱에서는 알림을 받을 수 없습니다.', 'This app can’t receive notifications.')}
        </p>
      )}
      {permission === 'denied' && (
        <Banner
          tone="accent"
          title={tr('폰에서 알림이 꺼져 있습니다', 'Notifications are off on your phone')}
          action={
            openSettings && (
              <Button size="sm" variant="secondary" onClick={openSettings}>
                {tr('설정 열기', 'Open settings')}
              </Button>
            )
          }
        >
          {openSettings
            ? tr(
                '폰의 설정에서 알림을 허용해 주세요.',
                'Allow notifications in your phone’s settings.',
              )
            : tr(
                `아이폰의 설정 → 알림 → ${appName}에서 ‘알림 허용’을 켜 주세요.`,
                `On your iPhone, open Settings → Notifications → ${appName} and turn on Allow Notifications.`,
              )}
        </Banner>
      )}
      {!isOn && (permission === 'prompt' || permission === 'granted') && (
        <>
          <p className="text-label text-text-muted">
            {tr(
              '앱을 닫아도 PC가 확인을 기다리거나 작업을 끝내면 알려 드립니다. 대화 내용은 알림에 나오지 않습니다.',
              'Even when the app is closed, you’ll know when your PC needs your approval or finishes a task. Notifications don’t show chat content.',
            )}
          </p>
          <Button variant="secondary" onClick={() => void center.enable()}>
            {tr('알림 켜기', 'Turn on notifications')}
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
            label={tr('알림 받기', 'Receive notifications')}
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
            label={tr('방해 금지 시간', 'Quiet hours')}
            description={tr(
              '이 시간에는 확인이 필요해도 알리지 않습니다',
              'No notifications during this time, even for approvals',
            )}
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
                  label={edge === 'start' ? tr('시작', 'From') : tr('끝', 'To')}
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
  relay: tr(
    '중계 서버에 알림을 보내는 설정이 없습니다. 서버를 설정한 뒤 앱을 다시 켜 주세요.',
    'The relay server isn’t set up to send notifications. Set up the server, then reopen the app.',
  ),
  failed: tr(
    '인터넷 연결을 확인하고 앱을 다시 켜 주세요.',
    'Check your internet connection and reopen the app.',
  ),
  conflict: tr(
    '먼저 연결한 PC와 다른 중계 서버를 씁니다. 아이폰은 중계 서버 한 곳의 알림만 받을 수 있습니다.',
    'It uses a different relay server from the PC you connected first. An iPhone can only receive notifications from one relay server.',
  ),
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
          ? tr('아직 알림을 받을 수 없습니다', 'Notifications aren’t available yet')
          : tr(`‘${name}’의 알림을 받을 수 없습니다`, `Can’t receive notifications from “${name}”`)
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
