import { Banner, Button, TextField } from '@tethercat/ui';
import { type SubmitEvent, useRef, useState } from 'react';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';

/** production 중계 서버를 배포하면(S18) 바꿉니다. */
const DEFAULT_URL = 'wss://tethercat-relay-staging.bbaa3218.workers.dev';

export interface RelayFormProps {
  url: string | null;
  submitLabel: string;
  onRegistered?: () => void;
}

export function RelayForm({ url, submitLabel, onRegistered }: RelayFormProps) {
  // 등록 키는 React 상태에 두지 않고 보낼 때 한 번만 읽습니다.
  const key = useRef<HTMLInputElement>(null);
  const [address, setAddress] = useState(url ?? DEFAULT_URL);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const input = key.current;
    if (!input || pending) return;
    setPending(true);
    setError(undefined);
    try {
      await unwrap(desktop.registerRelay({ url: address, key: input.value }));
      input.value = '';
      onRegistered?.();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setPending(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <TextField
        label="중계 서버 주소"
        value={address}
        onChange={(event) => setAddress(event.target.value)}
        spellCheck={false}
        required
      />
      <TextField
        ref={key}
        label="등록 키"
        type="password"
        autoComplete="off"
        hint="내 서버를 다른 사람이 쓰지 못하게 하는 키입니다. 한 번만 쓰고 저장하지 않습니다."
        required
      />
      {error !== undefined && <Banner role="alert" tone="danger" title={error} />}
      <Button type="submit" size="lg" loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
