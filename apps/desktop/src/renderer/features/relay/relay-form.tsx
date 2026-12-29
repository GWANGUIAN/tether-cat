import { Banner, Button, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';

const DEFAULT_URL = 'wss://relay.tethercat.app';

export interface RelayFormProps {
  url: string | null;
  submitLabel: string;
  onRegistered?: () => void;
}

export function RelayForm({ url, submitLabel, onRegistered }: RelayFormProps) {
  const [address, setAddress] = useState(url ?? DEFAULT_URL);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(undefined);
    try {
      await unwrap(desktop.registerRelay({ url: address }));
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
        hint="그대로 두면 됩니다. 직접 만든 서버를 쓸 때만 바꿔 주세요."
        required
      />
      {error !== undefined && <Banner role="alert" tone="danger" title={error} />}
      <Button type="submit" size="lg" loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
