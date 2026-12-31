import { Button, OtpInput, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { DEFAULT_RELAY_URL, normalizeRelayUrl } from './relay-url.js';
import { t } from '../../messages/index.js';

const CODE_LENGTH = 8;

export interface CodeFormProps {
  onSubmit: (input: { relayUrl: string; code: string }) => void;
}

export function CodeForm({ onSubmit }: CodeFormProps) {
  const [code, setCode] = useState('');
  const [address, setAddress] = useState(DEFAULT_RELAY_URL);
  const [showAddress, setShowAddress] = useState(false);
  const relayUrl = normalizeRelayUrl(address);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (relayUrl !== undefined && code.length === CODE_LENGTH) onSubmit({ relayUrl, code });
  };

  return (
    <form className="flex flex-col gap-5" onSubmit={submit}>
      <OtpInput
        label={t('pairing.connection-code')}
        length={CODE_LENGTH}
        value={code}
        onValueChange={setCode}
        getCellLabel={(position, length) =>
          t('pairing.digit-position-of-length', { position, length })
        }
      />
      {showAddress && (
        <TextField
          label={t('pairing.relay-server-address')}
          type="url"
          value={address}
          spellCheck={false}
          autoCapitalize="none"
          onChange={(event) => setAddress(event.target.value)}
          {...(relayUrl === undefined && {
            error: t('pairing.enter-address-that-starts'),
          })}
        />
      )}
      <Button
        type="submit"
        size="lg"
        block
        disabled={code.length < CODE_LENGTH || relayUrl === undefined}
      >
        {t('pairing.connect')}
      </Button>
      {!showAddress && (
        <Button variant="ghost" onClick={() => setShowAddress(true)}>
          {t('pairing.use-another-relay-server')}
        </Button>
      )}
    </form>
  );
}
