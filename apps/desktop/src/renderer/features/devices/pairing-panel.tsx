import { Banner, Button, Mascot, Spinner } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';
import { QrImage } from './qr-image.js';
import { useCountdown } from './use-countdown.js';
import { t } from '../../../messages/index.js';

type Kind = 'qr' | 'code';
type Pairing = AppState['pairing'];
interface Offer {
  kind: Kind;
  value: string;
  expiresAt: number;
}

const failures: Record<'failed' | 'expired' | 'too_many_failures', string> = {
  failed: t('devices.couldnt-connect-to-phone-create'),
  expired: t('devices.this-has-expired-please-create'),
  too_many_failures: t('devices.blocked-after-too-many-wrong'),
};

/** 보이는 동안만 새 폰을 받습니다. 화면을 벗어나면 QR과 코드를 바로 쓸 수 없게 합니다. */
export function PairingPanel({ pairing }: { pairing: Pairing }) {
  const [attempt, setAttempt] = useState<{ kind: Kind; number: number }>({ kind: 'qr', number: 0 });
  useEffect(() => () => void desktop.cancelPairing(), []);
  const start = (kind: Kind) => setAttempt(({ number }) => ({ kind, number: number + 1 }));
  return <Attempt key={attempt.number} kind={attempt.kind} pairing={pairing} onStart={start} />;
}

interface AttemptProps {
  kind: Kind;
  pairing: Pairing;
  onStart: (kind: Kind) => void;
}

/** QR이나 코드 하나입니다. 새로 만들 때마다 처음부터 다시 그립니다. */
function Attempt({ kind, pairing, onStart }: AttemptProps) {
  const [offer, setOffer] = useState<Offer>();
  const [error, setError] = useState<string>();
  const restart = () => onStart(kind);

  useEffect(() => {
    let isCurrent = true;
    unwrap(desktop.startPairing({ kind })).then(
      (created) => {
        if (isCurrent) setOffer(created);
      },
      (reason: unknown) => {
        if (isCurrent) setError(errorMessage(reason));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [kind]);

  if (error !== undefined) return <Failure message={error} onRetry={restart} />;
  if (!offer) {
    return (
      <div className="grid min-h-64 place-items-center">
        <Spinner size="lg" label={t('devices.preparing')} />
      </div>
    );
  }
  if (pairing.status === 'confirm') return <ConfirmDigits pairing={pairing} />;
  if (pairing.status !== 'ended') return <Waiting offer={offer} onStart={onStart} />;
  if (pairing.result !== 'paired') {
    return <Failure message={failures[pairing.result]} onRetry={restart} />;
  }
  const phoneName = pairing.phoneName ?? t('devices.your-phone');
  return (
    <output className="flex flex-col items-center gap-2 py-4 text-center">
      <Mascot pose="done" size={120} />
      <span className="text-title font-bold">{t('devices.connected')}</span>
      <span className="text-label text-text-muted">
        {t('devices.you-can-now-give', { phoneName })}
      </span>
    </output>
  );
}

function Waiting({ offer, onStart }: { offer: Offer; onStart: (kind: Kind) => void }) {
  const { kind, value, expiresAt } = offer;
  const secondsLeft = useCountdown(expiresAt);
  const restart = () => onStart(kind);
  if (secondsLeft === 0) return <Failure message={failures.expired} onRetry={restart} />;
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {kind === 'qr' ? (
        <>
          <p className="text-label text-text-muted">{t('devices.in-app-name-app', { appName })}</p>
          <QrImage value={value} label={t('devices.phone-connection-qr')} />
        </>
      ) : (
        <>
          <p className="text-label text-text-muted">
            {t('devices.in-app-name-app-on-your-phone', { appName })}
          </p>
          <p
            aria-label={t('devices.connection-code', { code: value.replaceAll(/\B/g, ' ') })}
            className="squircle rounded-card bg-surface px-6 py-5 text-display font-bold tracking-wider tabular-nums"
          >
            {value.slice(0, 4)} {value.slice(4)}
          </p>
        </>
      )}
      <p className="text-caption text-text-muted tabular-nums">
        {t('devices.works-once-for-next-minutes', {
          minutes: Math.floor(secondsLeft / 60),
          seconds: String(secondsLeft % 60).padStart(2, '0'),
        })}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" size="sm" onClick={restart}>
          {t('devices.create-new')}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onStart(kind === 'qr' ? 'code' : 'qr')}>
          {kind === 'qr' ? t('devices.connect-with-code-instead') : t('devices.connect-with-qr')}
        </Button>
      </div>
    </div>
  );
}

function ConfirmDigits({ pairing }: { pairing: Extract<Pairing, { status: 'confirm' }> }) {
  const { phoneName, digits, answered } = pairing;
  const answer = (matches: boolean) => void desktop.answerPairing({ digits, matches });
  return (
    <div aria-live="polite" className="flex flex-col items-center gap-4 text-center">
      <p className="text-label text-text-muted">
        {t('devices.check-that-these-match-numbers', { phoneName })}
      </p>
      <p className="squircle rounded-card bg-surface px-6 py-5 text-display font-bold tracking-wider tabular-nums">
        {digits}
      </p>
      {answered ? (
        <p className="text-label text-text-muted">{t('devices.please-confirm-on-your-phone')}</p>
      ) : (
        <div className="flex w-full gap-2 *:flex-1">
          <Button variant="secondary" size="lg" onClick={() => answer(false)}>
            {t('devices.they-dont-match')}
          </Button>
          <Button size="lg" onClick={() => answer(true)}>
            {t('devices.they-match')}
          </Button>
        </div>
      )}
      <p className="text-caption text-text-muted">
        {t('devices.if-numbers-are-different-someone')}
      </p>
    </div>
  );
}

function Failure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Banner role="alert" tone="danger" title={message} />
      <Button size="lg" onClick={onRetry}>
        {t('devices.create-new')}
      </Button>
    </div>
  );
}
