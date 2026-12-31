import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { appName } from '../../lib/app-name.js';
import type { DeviceLock } from '../device-lock.js';
import { System } from './system-plugin.js';
import { t } from '../../messages/index.js';

const verify = async (): Promise<boolean> => {
  try {
    await BiometricAuth.authenticate({
      androidTitle: t('platform.unlock-app-name', { appName }),
      // 지문이나 얼굴을 등록하지 않은 폰은 기기 암호로 확인합니다.
      allowDeviceCredential: true,
      androidConfirmationRequired: false,
    });
    return true;
  } catch {
    // 취소, 여러 번 틀림, 화면 잠금 없음이 모두 오류로 옵니다.
    return false;
  }
};

/** 지문이나 얼굴, 기기 암호로 확인합니다. */
export const androidLock: DeviceLock = {
  kind: 'device',
  isAvailable: async () => (await BiometricAuth.checkBiometry()).deviceIsSecure,
  prepare: verify,
  verify,
  reset: () => {},
  canAskWithoutTap: true,
  setRecentsHidden: (hidden) => void System.setRecentsHidden({ hidden }),
};
