import { Button, OtpInput, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { DEFAULT_RELAY_URL, normalizeRelayUrl } from './relay-url.js';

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
        label="연결 코드"
        length={CODE_LENGTH}
        value={code}
        onValueChange={setCode}
        getCellLabel={(position, length) => `${length}자리 중 ${position}번째 숫자`}
      />
      {showAddress && (
        <TextField
          label="중계 서버 주소"
          type="url"
          value={address}
          spellCheck={false}
          autoCapitalize="none"
          onChange={(event) => setAddress(event.target.value)}
          {...(relayUrl === undefined && { error: 'wss://로 시작하는 주소를 입력해 주세요.' })}
        />
      )}
      <Button
        type="submit"
        size="lg"
        block
        disabled={code.length < CODE_LENGTH || relayUrl === undefined}
      >
        연결
      </Button>
      {!showAddress && (
        <Button variant="ghost" onClick={() => setShowAddress(true)}>
          다른 중계 서버 사용
        </Button>
      )}
    </form>
  );
}
