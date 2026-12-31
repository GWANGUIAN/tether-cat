import { tr } from '@tethercat/protocol';
import { Button } from '@tethercat/ui';

export interface ConfirmDigitsProps {
  pcName: string;
  digits: string;
  onAnswer: (matches: boolean) => void;
}

/** PC와 폰 양쪽에서 같다고 해야 연결됩니다(ADR 0004). */
export function ConfirmDigits({ pcName, digits, onAnswer }: ConfirmDigitsProps) {
  return (
    <section className="flex flex-col items-center gap-5 text-center text-balance">
      <h1 className="text-title font-bold">
        {tr('두 화면의 숫자가 같나요?', 'Do both screens show the same numbers?')}
      </h1>
      <p className="text-label text-text-muted">
        {tr(
          `‘${pcName}’에 보이는 숫자와 같은지 확인해 주세요. PC에서도 확인해야 합니다.`,
          `Check that these match the numbers on ‘${pcName}’. You need to confirm on your PC too.`,
        )}
      </p>
      <p className="squircle rounded-card bg-surface px-6 py-5 text-display font-bold tracking-wider tabular-nums">
        {digits}
      </p>
      <div className="flex w-full gap-2 *:flex-1">
        <Button variant="secondary" size="lg" onClick={() => onAnswer(false)}>
          {tr('달라요', 'They don’t match')}
        </Button>
        <Button size="lg" onClick={() => onAnswer(true)}>
          {tr('같아요', 'They match')}
        </Button>
      </div>
    </section>
  );
}
