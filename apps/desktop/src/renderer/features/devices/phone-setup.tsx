import { Button } from '@tethercat/ui';
import { useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { PairingPanel } from './pairing-panel.js';
import { QrImage } from './qr-image.js';

const INSTALL_URL = 'https://tethercat.app';

/**
 * 설치용 QR과 연결용 QR을 헷갈리지 않게 한 번에 하나만 보여 줍니다. 연결용 QR은 설치를 마쳤다고 한
 * 뒤에 만듭니다.
 */
export function PhoneSetup({ pairing }: Pick<AppState, 'pairing'>) {
  const [isInstalled, setIsInstalled] = useState(false);
  if (isInstalled) {
    return (
      <div className="flex flex-col gap-4">
        <StepLabel number={2} name="연결하기" />
        <PairingPanel pairing={pairing} />
        <Button variant="ghost" size="sm" onClick={() => setIsInstalled(false)}>
          설치 방법 다시 보기
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <StepLabel number={1} name="폰에 설치하기" />
      <p className="text-label text-text-muted">
        폰의 <strong className="font-semibold text-text">기본 카메라</strong>로 비추면 {appName}{' '}
        설치 화면이 열립니다.
      </p>
      <QrImage value={INSTALL_URL} label="앱 설치 QR" />
      <p className="text-caption text-text-muted">{INSTALL_URL.replace('https://', '')}</p>
      <Button size="lg" block onClick={() => setIsInstalled(true)}>
        설치했어요
      </Button>
    </div>
  );
}

function StepLabel({ number, name }: { number: number; name: string }) {
  return (
    <p className="text-center text-label font-semibold">
      2단계 중 {number}단계 · {name}
    </p>
  );
}
