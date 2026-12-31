import { Button } from '@tethercat/ui';
import { useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { PairingPanel } from './pairing-panel.js';
import { InstallQr } from './install-qr.js';
import { t } from '../../../messages/index.js';

/**
 * 설치용 QR과 연결용 QR을 헷갈리지 않게 한 번에 하나만 보여 줍니다. 연결용 QR은 설치를 마쳤다고 한
 * 뒤에 만듭니다.
 */
export function PhoneSetup({ pairing }: Pick<AppState, 'pairing'>) {
  const [isInstalled, setIsInstalled] = useState(false);
  if (isInstalled) {
    return (
      <div className="flex flex-col gap-4">
        <StepLabel number={2} name={t('devices.connect')} />
        <PairingPanel pairing={pairing} />
        <Button variant="ghost" size="sm" onClick={() => setIsInstalled(false)}>
          {t('devices.show-install-steps-again')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <StepLabel number={1} name={t('devices.install-on-your-phone')} />
      <p className="text-label text-text-muted">
        {t('devices.scan-this-with-your-phones')}
        <strong className="font-semibold text-text">{t('devices.built-in-camera')}</strong>
        {t('devices.to-open-app-name-install', { appName })}
      </p>
      <InstallQr />
      <Button size="lg" block onClick={() => setIsInstalled(true)}>
        {t('devices.installed')}
      </Button>
    </div>
  );
}

function StepLabel({ number, name }: { number: number; name: string }) {
  return (
    <p className="text-center text-label font-semibold">
      {t('devices.step-number-of-2-name', { number, name })}
    </p>
  );
}
