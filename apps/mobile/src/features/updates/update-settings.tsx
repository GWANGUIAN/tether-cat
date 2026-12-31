import { tr } from '@tethercat/protocol';
import { Button, Progress } from '@tethercat/ui';
import { useSyncExternalStore } from 'react';
import type { PhoneUpdate, UpdateState } from './phone-update.js';
import { useUpdate, useUpdateState } from './update-context.js';

/** 설정의 버전과 업데이트입니다. */
export function UpdateSettings() {
  const update = useUpdate();
  return update && <VersionSection update={update} />;
}

function VersionSection({ update }: { update: PhoneUpdate }) {
  const state = useUpdateState(update);
  const version = useSyncExternalStore(
    update.installedVersion.subscribe,
    update.installedVersion.get,
  );
  return (
    <section className="flex flex-col gap-3" aria-label={tr('앱 버전', 'App version')}>
      <div className="flex flex-col gap-1">
        <h2 className="text-label font-bold text-text-muted">
          {tr(`앱 버전 ${version}`, `App version ${version}`)}
        </h2>
        <Description state={state} />
      </div>
      <Action update={update} state={state} />
    </section>
  );
}

function Description({ state }: { state: UpdateState }) {
  switch (state.status) {
    case 'idle':
    case 'checking':
      return (
        <p className="text-label text-text-muted">
          {tr('새 버전이 있으면 알려 드려요.', 'You’ll be told when there’s a new version.')}
        </p>
      );
    case 'current':
      return (
        <p className="text-label text-text-muted">{tr('최신 버전이에요.', 'You’re up to date.')}</p>
      );
    case 'available':
      return (
        <>
          <p className="text-label">
            {tr(
              `새 버전 ${state.version}이 있어요. PC 앱도 함께 업데이트해 주세요.`,
              `Version ${state.version} is available. Please update the PC app too.`,
            )}
          </p>
          <p className="text-label whitespace-pre-line text-text-muted">{state.notes}</p>
        </>
      );
    case 'downloading':
      return (
        <>
          <p className="pb-2 text-label tabular-nums">
            {tr(
              `${state.version} 받는 중 · ${state.percent}%`,
              `Downloading ${state.version} · ${state.percent}%`,
            )}
          </p>
          <Progress
            label={tr('새 버전 받는 중', 'Downloading the new version')}
            value={state.percent}
          />
        </>
      );
    case 'ready':
      return (
        <p className="text-label">
          {state.isBlocked
            ? tr(
                '열린 화면에서 이 앱의 설치를 허용한 뒤, 돌아와서 다시 눌러 주세요.',
                'Allow installs from this app on the screen that opens, then come back and tap again.',
              )
            : tr(
                '받았어요. 설치 화면에서 업데이트를 눌러 주세요. 대화와 연결은 그대로 남아요.',
                'Downloaded. Tap Update on the install screen. Your chats and connections stay.',
              )}
        </p>
      );
    case 'failed':
      return (
        <p role="alert" className="text-label text-danger-strong">
          {state.message}
        </p>
      );
  }
}

function Action({ update, state }: { update: PhoneUpdate; state: UpdateState }) {
  switch (state.status) {
    case 'downloading':
      return null;
    case 'available':
      return (
        <Button onClick={() => void update.download()}>
          {tr('받아서 설치', 'Download and install')}
        </Button>
      );
    case 'ready':
      return <Button onClick={() => void update.install()}>{tr('설치', 'Install')}</Button>;
    case 'idle':
    case 'checking':
    case 'current':
    case 'failed':
      return (
        <Button
          variant="secondary"
          loading={state.status === 'checking'}
          onClick={() => void update.check()}
        >
          {tr('업데이트 확인', 'Check for updates')}
        </Button>
      );
  }
}
