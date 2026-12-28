import { Banner, Button, Mascot, Spinner } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';
import { QrImage } from './qr-image.js';
import { useCountdown } from './use-countdown.js';

type Kind = 'qr' | 'code';
type Pairing = AppState['pairing'];
interface Offer {
  kind: Kind;
  value: string;
  expiresAt: number;
}

const failures: Record<'failed' | 'expired' | 'too_many_failures', string> = {
  failed: '폰과 연결하지 못했습니다. 새로 만들어 다시 해 주세요.',
  expired: '유효 시간이 지났습니다. 새로 만들어 주세요.',
  too_many_failures: '코드를 여러 번 잘못 입력해 막았습니다. 새로 만들어 주세요.',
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
        <Spinner size="lg" label="준비하는 중" />
      </div>
    );
  }
  if (pairing.status === 'confirm') return <ConfirmDigits pairing={pairing} />;
  if (pairing.status !== 'ended') return <Waiting offer={offer} onStart={onStart} />;
  if (pairing.result !== 'paired') {
    return <Failure message={failures[pairing.result]} onRetry={restart} />;
  }
  return (
    <output className="flex flex-col items-center gap-2 py-4 text-center">
      <Mascot pose="done" size={120} />
      <span className="text-title font-bold">연결했어요</span>
      <span className="text-label text-text-muted">
        이제 {pairing.phoneName ?? '폰'}에서 이 PC에 일을 시킬 수 있습니다.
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
          <p className="text-label text-text-muted">
            폰의 {appName} 앱에서 &lsquo;QR 스캔&rsquo;을 누르고 이 화면을 비춰 주세요.
          </p>
          <QrImage value={value} label="폰 연결 QR" />
        </>
      ) : (
        <>
          <p className="text-label text-text-muted">
            폰의 {appName} 앱에서 &lsquo;코드로 연결&rsquo;을 누르고 이 숫자를 입력해 주세요.
          </p>
          <p
            aria-label={`연결 코드 ${value.replaceAll(/\B/g, ' ')}`}
            className="squircle rounded-card bg-surface px-6 py-5 text-display font-bold tracking-wider tabular-nums"
          >
            {value.slice(0, 4)} {value.slice(4)}
          </p>
        </>
      )}
      <p className="text-caption text-text-muted tabular-nums">
        {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} 동안 한 번만 쓸
        수 있습니다. 다른 사람에게 보여 주지 마세요.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" size="sm" onClick={restart}>
          새로 만들기
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onStart(kind === 'qr' ? 'code' : 'qr')}>
          {kind === 'qr' ? '카메라 대신 코드로 연결' : 'QR로 연결'}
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
        &lsquo;{phoneName}&rsquo;에 보이는 숫자와 같은지 확인해 주세요.
      </p>
      <p className="squircle rounded-card bg-surface px-6 py-5 text-display font-bold tracking-wider tabular-nums">
        {digits}
      </p>
      {answered ? (
        <p className="text-label text-text-muted">폰에서도 확인해 주세요.</p>
      ) : (
        <div className="flex w-full gap-2 *:flex-1">
          <Button variant="secondary" size="lg" onClick={() => answer(false)}>
            달라요
          </Button>
          <Button size="lg" onClick={() => answer(true)}>
            같아요
          </Button>
        </div>
      )}
      <p className="text-caption text-text-muted">
        숫자가 다르면 다른 사람이 연결을 가로채는 것일 수 있습니다.
      </p>
    </div>
  );
}

function Failure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Banner role="alert" tone="danger" title={message} />
      <Button size="lg" onClick={onRetry}>
        새로 만들기
      </Button>
    </div>
  );
}
