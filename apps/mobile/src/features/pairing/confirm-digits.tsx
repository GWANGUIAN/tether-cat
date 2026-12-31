import { Button } from '@tethercat/ui';
import { t } from '../../messages/index.js';

export interface ConfirmDigitsProps {
  pcName: string;
  digits: string;
  onAnswer: (matches: boolean) => void;
}

/** PC와 폰 양쪽에서 같다고 해야 연결됩니다(ADR 0004). */
export function ConfirmDigits({ pcName, digits, onAnswer }: ConfirmDigitsProps) {
  return (
    <section className="flex flex-col items-center gap-5 text-center text-balance">
      <h1 className="text-title font-bold">{t('pairing.do-both-screens-show-same')}</h1>
      <p className="text-label text-text-muted">
        {t('pairing.check-that-these-match-numbers', { pcName })}
      </p>
      <p className="squircle rounded-card bg-surface px-6 py-5 text-display font-bold tracking-wider tabular-nums">
        {digits}
      </p>
      <div className="flex w-full gap-2 *:flex-1">
        <Button variant="secondary" size="lg" onClick={() => onAnswer(false)}>
          {t('pairing.they-dont-match')}
        </Button>
        <Button size="lg" onClick={() => onAnswer(true)}>
          {t('pairing.they-match')}
        </Button>
      </div>
    </section>
  );
}
