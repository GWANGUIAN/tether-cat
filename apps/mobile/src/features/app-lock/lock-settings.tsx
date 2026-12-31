import { Switch, useToast } from '@tethercat/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePlatform } from '../../lib/platform-context.js';
import type { AppLock } from './app-lock.js';
import { t } from '../../messages/index.js';

const descriptions = {
  device: t('app-lock.verifies'),
  passkey: t('app-lock.checks-with-face-id'),
};

/** 설정 화면의 앱 잠금 부분입니다. */
export function LockSettings({ lock }: { lock: AppLock }) {
  const device = usePlatform().lock;
  const { isEnabled, hidesRecents } = useSyncExternalStore(lock.state.subscribe, lock.state.get);
  const [isAvailable, setIsAvailable] = useState<boolean>();
  const toast = useToast();
  useEffect(() => {
    device.isAvailable().then(setIsAvailable, () => setIsAvailable(false));
  }, [device]);

  const change = async (next: boolean) => {
    if (await lock.setEnabled(next)) return;
    toast({
      title: t('app-lock.couldnt-verify'),
      tone: 'danger',
    });
  };

  return (
    <section aria-label={t('app-lock.app-lock')} className="flex flex-col gap-3">
      <Switch
        label={t('app-lock.app-lock')}
        description={
          isAvailable === false && !isEnabled
            ? t('app-lock.set-up-screen-lock')
            : descriptions[device.kind]
        }
        disabled={isAvailable !== true && !isEnabled}
        checked={isEnabled}
        onCheckedChange={(next) => void change(next)}
      />
      {device.setRecentsHidden && (
        <Switch
          label={t('app-lock.hide-in-recent-apps')}
          checked={hidesRecents}
          onCheckedChange={(next) => lock.setHidesRecents(next)}
        />
      )}
    </section>
  );
}
