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
        title="백업 만들기"
        description="대화, 파일, 예약, 자주 쓰는 지시, 설정을 암호로 잠근 파일 하나로 저장합니다. 로그인 정보, 기기 키, 내 정보는 넣지 않습니다."
        trailing={<CreateDialog />}
      />
      <ListItem
        title="백업에서 되돌리기"
        description="지금 데이터는 지우지 않고 따로 옮겨 둡니다. 되돌린 뒤에는 폰을 다시 연결해야 합니다."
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
        ? { title: '백업을 저장했습니다.', tone: 'success' }
        : {
            title: `백업을 저장했습니다. 다른 프로그램이 쓰고 있는 파일 ${String(skipped)}개는 넣지 못했습니다.`,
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
          만들기
        </Button>
      </DialogTrigger>
      <DialogContent
        title="백업 만들기"
        description="암호를 잊으면 백업을 열 수 없고, 되찾을 방법도 없습니다."
        closeLabel="닫기"
      >
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <TextField
            label="백업 암호"
            type="password"
            autoComplete="new-password"
            hint={`${String(MIN_BACKUP_PASSWORD)}자 이상`}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <TextField
            label="백업 암호 다시 입력"
            type="password"
            autoComplete="new-password"
            error={isDifferent ? '위에 입력한 암호와 다릅니다.' : undefined}
            value={repeated}
            onChange={(event) => setRepeated(event.target.value)}
          />
          <Button
            type="submit"
            loading={create.pending}
            disabled={!isLongEnough || repeated !== password}
          >
            저장할 곳 고르기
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
          되돌리기
        </Button>
      </DialogTrigger>
      <DialogContent
        title="백업에서 되돌리기"
        description="파일을 확인한 뒤 바꾸기 전에 한 번 더 묻습니다."
        closeLabel="닫기"
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (password !== '') restore.run();
          }}
        >
          <TextField
            label="백업 암호"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button type="submit" loading={restore.pending} disabled={password === ''}>
            백업 파일 고르기
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
