import { Button, Progress } from '@tethercat/ui';
import { useSyncExternalStore } from 'react';
import type { PhoneUpdate, UpdateState } from './phone-update.js';
import { useUpdate, useUpdateState } from './update-context.js';
import { t } from '../../messages/index.js';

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
    <section className="flex flex-col gap-3" aria-label={t('updates.app-version')}>
      <div className="flex flex-col gap-1">
        <h2 className="text-label font-bold text-text-muted">
          {t('updates.app-version-number', { version: version ?? '' })}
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
      return <p className="text-label text-text-muted">{t('updates.youll-be-told-when-theres')}</p>;
    case 'current':
      return <p className="text-label text-text-muted">{t('updates.youre-up-to-date')}</p>;
    case 'available':
      return (
        <>
          <p className="text-label">
            {t('updates.version-is-available-please', { version: state.version })}
          </p>
          <p className="text-label whitespace-pre-line text-text-muted">{state.notes}</p>
        </>
      );
    case 'downloading':
      return (
        <>
          <p className="pb-2 text-label tabular-nums">
            {t('updates.downloading-version-percent', {
              version: state.version,
              percent: state.percent,
            })}
          </p>
          <Progress label={t('updates.downloading-new-version')} value={state.percent} />
        </>
      );
    case 'ready':
      return (
        <p className="text-label">
          {state.isBlocked
            ? t('updates.allow-installs-from-this-app')
            : t('updates.downloaded-tap-update-on-install')}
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
        <Button onClick={() => void update.download()}>{t('updates.download-and-install')}</Button>
      );
    case 'ready':
      return <Button onClick={() => void update.install()}>{t('updates.install')}</Button>;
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
          {t('updates.check-for-updates')}
        </Button>
      );
  }
}
