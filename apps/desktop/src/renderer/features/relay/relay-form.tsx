import { Banner, Button, TextField } from '@tethercat/ui';
import { type SubmitEvent, useRef, useState } from 'react';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

const DEFAULT_URL = 'wss://relay.tethercat.app';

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
        label={t('relay.relay-server-address')}
        value={address}
        onChange={(event) => setAddress(event.target.value)}
        spellCheck={false}
        required
      />
      <TextField
        ref={key}
        label={t('relay.registration-key')}
        type="password"
        autoComplete="off"
        hint={t('relay.this-key-keeps-other-people')}
        required
      />
      {error !== undefined && <Banner role="alert" tone="danger" title={error} />}
      <Button type="submit" size="lg" loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
