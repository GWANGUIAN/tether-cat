import { plural, tr } from '@tethercat/protocol';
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

export function BackupRows() {
  return (
    <List variant="card">
      <ListItem
        title={tr('백업 만들기', 'Create backup')}
        description={tr(
          '대화, 파일, 예약, 자주 쓰는 지시, 설정을 암호로 잠근 파일 하나로 저장합니다. 로그인 정보, 기기 키, 내 정보는 넣지 않습니다.',
          'Saves chats, files, schedules, saved requests and settings in one password-protected file. Sign-in details, the device key and My info aren’t included.',
        )}
        trailing={<CreateDialog />}
      />
      <ListItem
        title={tr('백업에서 되돌리기', 'Restore from backup')}
        description={tr(
          '지금 데이터는 지우지 않고 따로 옮겨 둡니다. 되돌린 뒤에는 폰을 다시 연결해야 합니다.',
          'Your current data is moved aside, not deleted. You’ll need to reconnect your phones afterward.',
        )}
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
        ? { title: tr('백업을 저장했습니다.', 'Backup saved.'), tone: 'success' }
        : {
            title: tr(
              `백업을 저장했습니다. 다른 프로그램이 쓰고 있는 파일 ${String(skipped)}개는 넣지 못했습니다.`,
              `Backup saved. ${plural(skipped, 'file')} in use by other programs couldn’t be included.`,
            ),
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
          {tr('만들기', 'Create')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={tr('백업 만들기', 'Create backup')}
        description={tr(
          '암호를 잊으면 백업을 열 수 없고, 되찾을 방법도 없습니다.',
          'If you forget the password, the backup can’t be opened and there’s no way to recover it.',
        )}
        closeLabel={tr('닫기', 'Close')}
      >
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <TextField
            label={tr('백업 암호', 'Backup password')}
            type="password"
            autoComplete="new-password"
            hint={tr(
              `${String(MIN_BACKUP_PASSWORD)}자 이상`,
              `At least ${String(MIN_BACKUP_PASSWORD)} characters`,
            )}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <TextField
            label={tr('백업 암호 다시 입력', 'Enter the backup password again')}
            type="password"
            autoComplete="new-password"
            error={
              isDifferent
                ? tr('위에 입력한 암호와 다릅니다.', 'This doesn’t match the password above.')
                : undefined
            }
            value={repeated}
            onChange={(event) => setRepeated(event.target.value)}
          />
          <Button
            type="submit"
            loading={create.pending}
            disabled={!isLongEnough || repeated !== password}
          >
            {tr('저장할 곳 고르기', 'Choose where to save')}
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
          {tr('되돌리기', 'Restore')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={tr('백업에서 되돌리기', 'Restore from backup')}
        description={tr(
          '파일을 확인한 뒤 바꾸기 전에 한 번 더 묻습니다.',
          'After checking the file, we’ll ask once more before changing anything.',
        )}
        closeLabel={tr('닫기', 'Close')}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (password !== '') restore.run();
          }}
        >
          <TextField
            label={tr('백업 암호', 'Backup password')}
            type="password"
            autoComplete="off"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button type="submit" loading={restore.pending} disabled={password === ''}>
            {tr('백업 파일 고르기', 'Choose backup file')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
