import { Button, ListItem, Progress } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

/** 설치된 버전과 업데이트의 진행 상태입니다. 상태마다 할 일을 하나만 보여 줍니다. */
export function UpdateRow({ app, update }: Pick<AppState, 'app' | 'update'>) {
  const check = useAction(() => unwrap(desktop.checkForUpdate()));
  const download = useAction(() => unwrap(desktop.downloadUpdate()));
  const install = useAction(() => unwrap(desktop.installUpdate()));
  const action = {
    unsupported: undefined,
    available: { label: t('updates.download'), ...download },
    ready: { label: platformWords[app.platform].installUpdate.label, ...install },
    downloading: undefined,
    idle: { label: t('updates.check-for-updates'), ...check },
    checking: { label: t('updates.check-for-updates'), run: check.run, pending: true },
    current: { label: t('updates.check-for-updates'), ...check },
    failed: { label: t('updates.check-again'), ...check },
  }[update.status];
  return (
    <ListItem
      title={t('updates.version', { version: app.version })}
      description={<Description app={app} update={update} />}
      trailing={
        action && (
          <Button
            variant={
              update.status === 'available' || update.status === 'ready' ? 'primary' : 'secondary'
            }
            size="sm"
            loading={action.pending}
            onClick={action.run}
          >
            {action.label}
          </Button>
        )
      }
    />
  );
}

function Description({ app, update }: Pick<AppState, 'app' | 'update'>) {
  switch (update.status) {
    case 'unsupported':
      return platformWords[app.platform].updateUnsupported;
    case 'idle':
    case 'checking':
      return t('updates.youll-be-told-when-theres');
    case 'current':
      return t('updates.youre-up-to-date');
    case 'failed':
      return <span role="alert">{update.message}</span>;
    case 'downloading':
      return (
        <span className="flex flex-col gap-2">
          <span className="tabular-nums">
            {t('updates.downloading-version-percent', {
              version: update.version,
              percent: update.percent,
            })}
          </span>
          <Progress label={t('updates.downloading-new-version')} value={update.percent} />
        </span>
      );
    case 'available':
    case 'ready':
      return (
        <span className="flex flex-col gap-1">
          <span>
            {update.status === 'ready'
              ? t('updates.version-is-ready-to-install', {
                  version: update.version,
                  hint: platformWords[app.platform].installUpdate.hint,
                })
              : t('updates.new-version-sentence', { version: update.version })}
          </span>
          <span className="whitespace-pre-line">{update.notes}</span>
        </span>
      );
  }
}
