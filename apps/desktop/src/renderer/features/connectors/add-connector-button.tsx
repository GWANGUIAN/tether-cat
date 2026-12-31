import { PlusIcon } from '@phosphor-icons/react';
import { tr } from '@tethercat/protocol';
import { Button, Dialog, DialogContent, DialogTrigger, RadioGroup, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { desktop, errorMessage, unwrap } from '../../lib/desktop.js';

const kinds = [
  {
    value: 'remote',
    label: tr('인터넷 주소', 'Web address'),
    description: tr(
      '서비스가 알려 준 MCP 주소로 연결합니다.',
      'Connects using the MCP address the service gave you.',
    ),
  },
  {
    value: 'local',
    label: tr('이 PC에서 실행', 'Run on this PC'),
    description: tr(
      '명령을 보여 드리고, 허용하면 작업할 때 실행합니다.',
      'Shows you the command and, if you allow it, runs it during tasks.',
    ),
  },
];

/** 목록에 없는 MCP를 추가합니다. PC에서만 할 수 있습니다. */
export function AddConnectorButton() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" icon={<PlusIcon weight="bold" />} className="self-start">
          {tr('직접 추가', 'Add your own')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={tr('연동 직접 추가', 'Add your own connector')}
        description={tr(
          '직접 추가한 연동은 무슨 일을 하든 매번 승인을 받습니다.',
          'Connectors you add always ask for approval, whatever they do.',
        )}
        closeLabel={tr('닫기', 'Close')}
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
        label={tr('연결 방식', 'Connection type')}
        options={kinds}
        value={kind}
        onValueChange={setKind}
      />
      <TextField
        label={tr('이름', 'Name')}
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <TextField
        label={kind === 'remote' ? tr('주소', 'Address') : tr('명령', 'Command')}
        hint={
          kind === 'remote'
            ? tr(
                'https로 시작하는 주소입니다. 비밀번호나 키가 든 주소는 넣지 마세요.',
                'An address that starts with https. Don’t use one that contains a password or key.',
              )
            : tr(
                '비밀번호나 키를 명령에 적지 마세요. 암호화하지 않고 저장합니다.',
                'Don’t put passwords or keys in the command. It’s saved without encryption.',
              )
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
        {tr('추가', 'Add')}
      </Button>
    </form>
  );
}
