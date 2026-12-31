import { TrashIcon } from '@phosphor-icons/react';
import { tr } from '@tethercat/protocol';
import { Button, IconButton, List, ListItem, TextField } from '@tethercat/ui';
import { type FormEvent, useState } from 'react';
import { desktop, errorMessage, unwrap, useAction } from '../../lib/desktop.js';

/** 작업에 쓰는 브라우저가 열지 않을 사이트를 정합니다. */
export function BlockedSites({ sites }: { sites: readonly string[] }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const add = useAction(async () => {
    try {
      await unwrap(desktop.blockSite({ site: text }));
      setText('');
    } catch (reason) {
      setError(errorMessage(reason));
    }
  });
  const remove = useAction((site: string) => unwrap(desktop.unblockSite({ site })));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    if (text.trim() !== '') add.run();
  };
  return (
    <>
      <form onSubmit={submit} className="flex items-start gap-2">
        <TextField
          className="flex-1"
          label={tr('열지 않을 사이트', 'Blocked sites')}
          hint={tr(
            '작업할 때 이 사이트와 하위 주소를 열지 않습니다.',
            'Tasks won’t open these sites or their subdomains.',
          )}
          placeholder="example.com"
          value={text}
          error={error}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="secondary" className="mt-8" loading={add.pending}>
          {tr('추가', 'Add')}
        </Button>
      </form>
      {sites.length > 0 && (
        <List variant="card" aria-label={tr('열지 않는 사이트', 'Blocked sites')}>
          {sites.map((site) => (
            <ListItem
              key={site}
              title={site}
              trailing={
                <IconButton
                  size="sm"
                  label={tr(`${site} 빼기`, `Remove ${site}`)}
                  icon={<TrashIcon />}
                  onClick={() => remove.run(site)}
                />
              }
            />
          ))}
        </List>
      )}
    </>
  );
}
