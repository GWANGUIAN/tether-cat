import { tr } from '@tethercat/protocol';
import { Button, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';

export interface ClientFormProps {
  client: AppState['connectors']['clients'][number];
  onSaved: () => void;
}

/** 서비스에 직접 등록한 앱의 값을 받습니다. main으로 보낸 뒤에는 화면에 남기지 않습니다. */
export function ClientForm({ client, onSaved }: ClientFormProps) {
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const save = useAction(async () => {
    await unwrap(desktop.registerConnectorClient({ group: client.group, id, secret }));
    setId('');
    setSecret('');
    onSaved();
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (id.trim() !== '') save.run();
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4 pt-2" aria-label={client.name}>
      <ol className="flex list-decimal flex-col gap-1 pl-5 text-label text-text-muted">
        {client.help.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <TextField
        label={tr('클라이언트 ID', 'Client ID')}
        autoComplete="off"
        value={id}
        onChange={(event) => setId(event.target.value)}
      />
      <TextField
        type="password"
        label={tr('클라이언트 보안 비밀번호', 'Client secret')}
        hint={tr('없으면 비워 둡니다.', 'Leave blank if there isn’t one.')}
        autoComplete="off"
        value={secret}
        onChange={(event) => setSecret(event.target.value)}
      />
      <Button type="submit" loading={save.pending} disabled={id.trim() === ''}>
        {tr('저장', 'Save')}
      </Button>
    </form>
  );
}
