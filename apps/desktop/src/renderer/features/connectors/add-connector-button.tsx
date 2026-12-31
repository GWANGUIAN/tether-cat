import { PlusIcon } from '@phosphor-icons/react';
import { Button, Dialog, DialogContent, DialogTrigger, RadioGroup, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

const kinds = [
  {
    value: 'remote',
    label: t('connectors.web-address'),
    description: t('connectors.connects-using-mcp-address-service'),
  },
  {
    value: 'local',
    label: t('connectors.run-on-this-pc'),
    description: t('connectors.shows-you-command'),
  },
];

/** 목록에 없는 MCP를 추가합니다. PC에서만 할 수 있습니다. */
export function AddConnectorButton() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" icon={<PlusIcon weight="bold" />} className="self-start">
          {t('connectors.add-your-own')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={t('connectors.add-your-own-connector')}
        description={t('connectors.connectors-you-add-always-ask')}
        closeLabel={t('connectors.close')}
      >
        <AddForm onAdded={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddForm({ onAdded }: { onAdded: () => void }) {
  const [kind, setKind] = useState('remote');
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  const add = async (event: SubmitEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError(undefined);
    try {
      if (kind === 'remote') await unwrap(desktop.addRemoteConnector({ name, url: target }));
      else {
        const { added } = await unwrap(desktop.addLocalConnector({ name, command: target }));
        if (!added) return;
      }
      onAdded();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void add(event)} className="flex flex-col gap-4">
      <RadioGroup
        label={t('connectors.connection-type')}
        options={kinds}
        value={kind}
        onValueChange={setKind}
      />
      <TextField
        label={t('connectors.name')}
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <TextField
        label={kind === 'remote' ? t('connectors.address') : t('connectors.command')}
        hint={
          kind === 'remote'
            ? t('connectors.address-that-starts-with-https')
            : t('connectors.dont-put-passwords-or-keys')
        }
        placeholder={kind === 'remote' ? 'https://example.com/mcp' : 'npx -y some-mcp-server'}
        value={target}
        error={error}
        onChange={(event) => setTarget(event.target.value)}
      />
      <Button
        type="submit"
        loading={isSaving}
        disabled={name.trim() === '' || target.trim() === ''}
      >
        {t('connectors.add')}
      </Button>
    </form>
  );
}
