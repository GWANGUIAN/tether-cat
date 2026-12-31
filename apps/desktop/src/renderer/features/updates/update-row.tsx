import { tr } from '@tethercat/protocol';
import { Button, ListItem, Progress } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';

/** 설치된 버전과 업데이트의 진행 상태입니다. 상태마다 할 일을 하나만 보여 줍니다. */
export function UpdateRow({ app, update }: Pick<AppState, 'app' | 'update'>) {
  const check = useAction(() => unwrap(desktop.checkForUpdate()));
  const download = useAction(() => unwrap(desktop.downloadUpdate()));
  const install = useAction(() => unwrap(desktop.installUpdate()));
  const action = {
    unsupported: undefined,
    available: { label: tr('받기', 'Download'), ...download },
    ready: { label: platformWords[app.platform].installUpdate.label, ...install },
    downloading: undefined,
    idle: { label: tr('업데이트 확인', 'Check for updates'), ...check },
    checking: { label: tr('업데이트 확인', 'Check for updates'), run: check.run, pending: true },
    current: { label: tr('업데이트 확인', 'Check for updates'), ...check },
    failed: { label: tr('다시 확인', 'Check again'), ...check },
  }[update.status];
  return (
    <ListItem
      title={tr(`버전 ${app.version}`, `Version ${app.version}`)}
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
      return tr('새 버전이 있으면 알려 드립니다.', 'You’ll be told when there’s a new version.');
    case 'current':
      return tr('최신 버전입니다.', 'You’re up to date.');
    case 'failed':
      return <span role="alert">{update.message}</span>;
    case 'downloading':
      return (
        <span className="flex flex-col gap-2">
          <span className="tabular-nums">
            {tr(
              `${update.version} 받는 중 · ${update.percent}%`,
              `Downloading ${update.version} · ${update.percent}%`,
            )}
          </span>
          <Progress
            label={tr('새 버전 받는 중', 'Downloading the new version')}
            value={update.percent}
          />
        </span>
      );
    case 'available':
    case 'ready':
      return (
        <span className="flex flex-col gap-1">
          <span>
            {update.status === 'ready'
              ? tr(
                  `${update.version}을 설치할 준비가 됐습니다. ${platformWords[app.platform].installUpdate.hint}`,
                  `${update.version} is ready to install. ${platformWords[app.platform].installUpdate.hint}`,
                )
              : tr(
                  `새 버전 ${update.version}이 있습니다.`,
                  `Version ${update.version} is available.`,
                )}
          </span>
          <span className="whitespace-pre-line">{update.notes}</span>
        </span>
      );
  }
}
