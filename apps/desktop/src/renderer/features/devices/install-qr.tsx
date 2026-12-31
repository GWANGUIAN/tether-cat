import { tr } from '@tethercat/protocol';
import { Banner, Button, Spinner } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';
import { QrImage } from './qr-image.js';
import { useCountdown } from './use-countdown.js';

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
        <Spinner size="lg" label={tr('준비하는 중', 'Preparing')} />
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
    return (
      <Failure
        message={tr(
          '유효 시간이 지났습니다. 새로 만들어 주세요.',
          'This has expired. Please create a new one.',
        )}
        onRetry={onRetry}
      />
    );
  }
  return (
    <>
      <QrImage value={url} label={tr('앱 설치 QR', 'App install QR')} />
      <p className="text-caption text-text-muted tabular-nums">
        {tr(
          `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')} 동안 한 번만 쓸 수 있습니다. 다른 사람에게 보여 주지 마세요.`,
          `Works once, for the next ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}. Don’t show it to anyone else.`,
        )}
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {tr('새로 만들기', 'Create new')}
      </Button>
    </>
  );
}

function Failure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex w-full flex-col gap-4">
      <Banner role="alert" tone="danger" title={message} />
      <Button variant="secondary" onClick={onRetry}>
        {tr('새로 만들기', 'Create new')}
      </Button>
    </div>
  );
}
