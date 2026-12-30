import { errorMessage } from '@tethercat/chat';
import { type PairingRecord, pairByCode, pairByQr } from '@tethercat/client';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Banner, Button, IconButton, Mascot, Spinner } from '@tethercat/ui';
import { useEffect, useRef, useState } from 'react';
import { appName } from '../../lib/app-name.js';
import { useBack } from '../../lib/back-stack.js';
import { usePlatform } from '../../lib/platform-context.js';
import { CodeForm } from './code-form.js';
import { ConfirmDigits } from './confirm-digits.js';

type Step =
  | { name: 'welcome' }
  | { name: 'code' }
  | { name: 'connecting' }
  | { name: 'confirm'; pcName: string; digits: string; answer: (matches: boolean) => void };

const notices = {
  revoked: 'PC에서 이 폰의 연결을 해제해 저장된 대화를 지웠습니다.',
  unreadable: '저장된 연결 정보를 읽을 수 없습니다. PC와 다시 연결해 주세요.',
};

export interface PairingScreenProps {
  notice?: keyof typeof notices | undefined;
  onPaired: (record: PairingRecord) => Promise<void>;
  /** 이미 연결한 PC가 있어 그만두고 돌아갈 수 있습니다. */
  onCancel?: () => void;
}

export function PairingScreen({ notice, onPaired, onCancel }: PairingScreenProps) {
  const platform = usePlatform();
  const [step, setStep] = useState<Step>({ name: 'welcome' });
  const [error, setError] = useState<string>();
  /** 뒤로 가기로 그만둔 뒤에 끝난 연결은 쓰지 않습니다. */
  const attempt = useRef(0);

  const isPairing = step.name !== 'welcome';
  useEffect(() => {
    platform.setBusy(isPairing);
    return () => platform.setBusy(false);
  }, [platform, isPairing]);

  const leave = (next: Step) => {
    attempt.current++;
    if (step.name === 'confirm') step.answer(false);
    setError(undefined);
    setStep(next);
  };
  useBack(onCancel !== undefined, () => onCancel?.());
  useBack(isPairing, () => leave({ name: 'welcome' }));

  const connect = async (
    from: Step,
    pair: (phoneName: string, isCurrent: () => boolean) => Promise<PairingRecord>,
  ) => {
    const current = ++attempt.current;
    const isCurrent = () => attempt.current === current;
    setError(undefined);
    setStep({ name: 'connecting' });
    try {
      const record = await pair(await platform.deviceName(), isCurrent);
      if (isCurrent()) await onPaired(record);
    } catch (reason) {
      if (!isCurrent()) return;
      setError(errorMessage(reason));
      setStep(from);
    }
  };

  const scan = async () => {
    setError(undefined);
    const result = await platform.scanQr();
    if (result.status === 'scanned') {
      await connect({ name: 'welcome' }, (name) => pairByQr(result.text, name));
    } else if (result.status === 'unavailable') {
      setError('카메라를 쓸 수 없습니다. PC 화면에서 코드를 만들어 숫자로 연결해 주세요.');
      setStep({ name: 'code' });
    }
  };

  const connectByCode = ({ relayUrl, code }: { relayUrl: string; code: string }) =>
    connect({ name: 'code' }, (phoneName, isCurrent) =>
      pairByCode({
        relayUrl,
        code,
        phoneName,
        confirmDigits: ({ pcName, digits }) =>
          new Promise((resolve) => {
            if (!isCurrent()) {
              resolve(false);
              return;
            }
            const answer = (matches: boolean) => {
              if (matches) setStep({ name: 'connecting' });
              resolve(matches);
            };
            setStep({ name: 'confirm', pcName, digits, answer });
          }),
      }),
    );

  const alert = error !== undefined && <Banner role="alert" tone="danger" title={error} />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      {onCancel && step.name === 'welcome' && (
        <IconButton
          label="뒤로"
          icon={<ArrowLeftIcon weight="bold" />}
          className="absolute top-[max(8px,env(safe-area-inset-top))] left-2"
          onClick={onCancel}
        />
      )}
      {step.name === 'welcome' && (
        <>
          <Intro
            pose="hello"
            title={onCancel ? '다른 PC를 연결해 주세요' : 'PC와 연결해 주세요'}
            description={
              onCancel
                ? `새 PC의 ${appName} 앱에서 ‘폰 연결’을 누르면 QR이 나옵니다. 지금 연결된 PC와 대화는 그대로 남아요.`
                : `PC의 ${appName} 앱에서 ‘폰 연결’을 누르면 QR이 나옵니다.`
            }
          />
          {alert || (notice && <Banner tone="accent" title={notices[notice]} />)}
          <div className="flex flex-col gap-2">
            <Button size="lg" block onClick={() => void scan()}>
              QR 스캔
            </Button>
            <Button size="lg" variant="secondary" block onClick={() => leave({ name: 'code' })}>
              코드로 연결
            </Button>
          </div>
        </>
      )}
      {step.name === 'code' && (
        <>
          <Intro
            pose="connect"
            title="코드로 연결"
            description="PC의 폰 연결 화면에서 ‘카메라 대신 코드로 연결’을 누르면 숫자 8자리가 나옵니다."
          />
          {alert}
          <CodeForm onSubmit={(input) => void connectByCode(input)} />
        </>
      )}
      {step.name === 'connecting' && (
        <div className="grid place-items-center gap-4 text-center">
          <Mascot pose="connect" size={140} />
          <Spinner size="lg" label="PC와 연결하는 중" />
          <p className="text-label text-text-muted">PC와 연결하는 중</p>
        </div>
      )}
      {step.name === 'confirm' && <ConfirmDigits {...step} onAnswer={step.answer} />}
    </main>
  );
}

function Intro({
  pose,
  title,
  description,
}: {
  pose: 'hello' | 'connect';
  title: string;
  description: string;
}) {
  return (
    <header className="flex flex-col items-center gap-2 text-center text-balance">
      <Mascot pose={pose} size={160} />
      <h1 className="text-title font-bold">{title}</h1>
      <p className="text-label text-text-muted">{description}</p>
    </header>
  );
}
