import { TrashIcon } from '@phosphor-icons/react';
import { Button, IconButton, List, ListItem, TextField } from '@tethercat/ui';
import { type FormEvent, useState } from 'react';
import { desktop, errorMessage, unwrap, useAction } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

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
          label={t('settings.blocked-sites')}
          hint={t('settings.tasks-wont-open-these-sites')}
          placeholder="example.com"
          value={text}
          error={error}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="secondary" className="mt-8" loading={add.pending}>
          {t('settings.add')}
        </Button>
      </form>
      {sites.length > 0 && (
        <List variant="card" aria-label={t('settings.blocked-sites-list')}>
          {sites.map((site) => (
            <ListItem
              key={site}
              title={site}
              trailing={
                <IconButton
                  size="sm"
                  label={t('settings.remove-site', { site })}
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
