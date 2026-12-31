import { tr } from '@tethercat/protocol';
import { Button } from '@tethercat/ui';
import { useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { PairingPanel } from './pairing-panel.js';
import { InstallQr } from './install-qr.js';

/**
 * 설치용 QR과 연결용 QR을 헷갈리지 않게 한 번에 하나만 보여 줍니다. 연결용 QR은 설치를 마쳤다고 한
 * 뒤에 만듭니다.
 */
export function PhoneSetup({ pairing }: Pick<AppState, 'pairing'>) {
  const [isInstalled, setIsInstalled] = useState(false);
  if (isInstalled) {
    return (
      <div className="flex flex-col gap-4">
        <StepLabel number={2} name={tr('연결하기', 'Connect')} />
        <PairingPanel pairing={pairing} />
        <Button variant="ghost" size="sm" onClick={() => setIsInstalled(false)}>
          {tr('설치 방법 다시 보기', 'Show install steps again')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <StepLabel number={1} name={tr('폰에 설치하기', 'Install on your phone')} />
      <p className="text-label text-text-muted">
        {tr('폰의 ', 'Scan this with your phone’s ')}
        <strong className="font-semibold text-text">{tr('기본 카메라', 'built-in camera')}</strong>
        {tr(
          `로 비추면 ${appName} 설치 화면이 열립니다.`,
          ` to open the ${appName} install screen.`,
        )}
      </p>
      <InstallQr />
      <Button size="lg" block onClick={() => setIsInstalled(true)}>
        {tr('설치했어요', 'Installed')}
      </Button>
    </div>
  );
}

function StepLabel({ number, name }: { number: number; name: string }) {
  return (
    <p className="text-center text-label font-semibold">
      {tr(`2단계 중 ${number}단계 · ${name}`, `Step ${number} of 2 · ${name}`)}
    </p>
  );
}
