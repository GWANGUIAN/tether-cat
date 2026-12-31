import {
  Button,
  Dialog,
  DialogContent,
  DialogTrigger,
  List,
  ListItem,
  TextField,
  useToast,
} from '@tethercat/ui';
import { type FormEvent, useState } from 'react';
import { MIN_BACKUP_PASSWORD } from '../../../shared/app-state.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

export function BackupRows() {
  return (
    <List variant="card">
      <ListItem
        title={t('settings.create-backup')}
        description={t('settings.saves-chats-files-schedules-saved')}
        trailing={<CreateDialog />}
      />
      <ListItem
        title={t('settings.restore-from-backup')}
        description={t('settings.your-current-data-is-moved')}
        trailing={<RestoreDialog />}
      />
    </List>
  );
}

function CreateDialog() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const change = (next: boolean) => {
    setOpen(next);
    setPassword('');
    setRepeated('');
  };
  const create = useAction(async () => {
    const { saved, skipped } = await unwrap(desktop.createBackup({ password }));
    if (!saved) return;
    change(false);
    toast(
      skipped === 0
        ? { title: t('settings.backup-saved'), tone: 'success' }
        : {
            title: t('settings.backup-saved-skipped-files', { skipped }),
            tone: 'accent',
          },
    );
  });
  const isLongEnough = password.length >= MIN_BACKUP_PASSWORD;
  const isDifferent = repeated !== '' && repeated !== password;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isLongEnough && repeated === password) create.run();
  };
  return (
    <Dialog open={open} onOpenChange={(next) => create.pending || change(next)}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          {t('settings.create')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={t('settings.create-backup')}
        description={t('settings.if-you-forget-password-backup')}
        closeLabel={t('settings.close')}
      >
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <TextField
            label={t('settings.backup-password')}
            type="password"
            autoComplete="new-password"
            hint={t('settings.at-least-min-characters', { min: MIN_BACKUP_PASSWORD })}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <TextField
            label={t('settings.enter-backup-password-again')}
            type="password"
            autoComplete="new-password"
            error={isDifferent ? t('settings.this-doesnt-match-password-above') : undefined}
            value={repeated}
            onChange={(event) => setRepeated(event.target.value)}
          />
          <Button
            type="submit"
            loading={create.pending}
            disabled={!isLongEnough || repeated !== password}
          >
            {t('settings.choose-where-to-save')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RestoreDialog() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const change = (next: boolean) => {
    setOpen(next);
    setPassword('');
  };
  const restore = useAction(async () => {
    const { restarting } = await unwrap(desktop.restoreBackup({ password }));
    if (restarting) change(false);
  });
  return (
    <Dialog open={open} onOpenChange={(next) => restore.pending || change(next)}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          {t('settings.restore')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={t('settings.restore-from-backup')}
        description={t('settings.after-checking-file-well-ask')}
        closeLabel={t('settings.close')}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (password !== '') restore.run();
          }}
        >
          <TextField
            label={t('settings.backup-password')}
            type="password"
            autoComplete="off"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button type="submit" loading={restore.pending} disabled={password === ''}>
            {t('settings.choose-backup-file')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
