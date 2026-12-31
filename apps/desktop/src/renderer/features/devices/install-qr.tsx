import { Banner, Button, Spinner } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';
import { QrImage } from './qr-image.js';
import { useCountdown } from './use-countdown.js';
import { t } from '../../../messages/index.js';

/** 폰에 앱을 설치하는 일회용 QR입니다. 새로 만들면 이전 QR은 쓸 수 없습니다. */
export function InstallQr() {
  const [attempt, setAttempt] = useState(0);
  return <Attempt key={attempt} onRetry={() => setAttempt((number) => number + 1)} />;
}

function Attempt({ onRetry }: { onRetry: () => void }) {
  const [link, setLink] = useState<{ url: string; expiresAt: number }>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let isCurrent = true;
    unwrap(desktop.createInstallLink()).then(
      (created) => {
        if (isCurrent) setLink(created);
      },
      (reason: unknown) => {
        if (isCurrent) setError(errorMessage(reason));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, []);

  if (error !== undefined) return <Failure message={error} onRetry={onRetry} />;
  if (!link) {
    return (
      <div className="grid min-h-64 place-items-center">
        <Spinner size="lg" label={t('devices.preparing')} />
      </div>
    );
  }
  return <Link {...link} onRetry={onRetry} />;
}

function Link({
  url,
  expiresAt,
  onRetry,
}: {
  url: string;
  expiresAt: number;
  onRetry: () => void;
}) {
  const secondsLeft = useCountdown(expiresAt);
  if (secondsLeft === 0) {
    return <Failure message={t('devices.this-has-expired-please-create')} onRetry={onRetry} />;
  }
  return (
    <>
      <QrImage value={url} label={t('devices.app-install-qr')} />
      <p className="text-caption text-text-muted tabular-nums">
        {t('devices.works-once-for-next-minutes', {
          minutes: Math.floor(secondsLeft / 60),
          seconds: String(secondsLeft % 60).padStart(2, '0'),
        })}
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t('devices.create-new')}
      </Button>
    </>
  );
}

function Failure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex w-full flex-col gap-4">
      <Banner role="alert" tone="danger" title={message} />
      <Button variant="secondary" onClick={onRetry}>
        {t('devices.create-new')}
      </Button>
    </div>
  );
}
