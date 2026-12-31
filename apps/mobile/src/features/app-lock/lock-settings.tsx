import { tr } from '@tethercat/protocol';
import { Switch, useToast } from '@tethercat/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePlatform } from '../../lib/platform-context.js';
import type { AppLock } from './app-lock.js';

const descriptions = {
  device: tr(
    '앱을 열 때 지문이나 얼굴, 폰의 잠금으로 본인인지 확인합니다.',
    'Verifies it’s you with your fingerprint, face or screen lock when you open the app.',
  ),
  passkey: tr(
    '앱을 열 때 Face ID나 암호로 확인합니다. 웹 앱이라 안드로이드 앱의 잠금보다 약합니다. 폰을 잠깐 집어 든 사람은 막지만, 기기를 해킹한 사람까지 막지는 못합니다.',
    'Checks with Face ID or your passcode when you open the app. As a web app, it’s weaker than the lock in the Android app. It stops someone who briefly picks up your phone, but not someone who has hacked the device.',
  ),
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
      title: tr(
        '본인인지 확인하지 못해 바꾸지 않았습니다.',
        'Couldn’t verify it’s you, so nothing was changed.',
      ),
      tone: 'danger',
    });
  };

  return (
    <section aria-label={tr('앱 잠금', 'App lock')} className="flex flex-col gap-3">
      <Switch
        label={tr('앱 잠금', 'App lock')}
        description={
          isAvailable === false && !isEnabled
            ? tr(
                '폰에 화면 잠금을 설정하면 켤 수 있습니다.',
                'Set up a screen lock on your phone to turn this on.',
              )
            : descriptions[device.kind]
        }
        disabled={isAvailable !== true && !isEnabled}
        checked={isEnabled}
        onCheckedChange={(next) => void change(next)}
      />
      {device.setRecentsHidden && (
        <Switch
          label={tr('최근 앱 화면에서 가리기', 'Hide in recent apps')}
          checked={hidesRecents}
          onCheckedChange={(next) => lock.setHidesRecents(next)}
        />
      )}
    </section>
  );
}
