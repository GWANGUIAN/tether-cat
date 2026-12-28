import { DotsThreeIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import {
  AlertDialog,
  AlertDialogContent,
  Button,
  Dialog,
  DialogContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  List,
  RadioGroup,
  TextField,
  WorkspaceTile,
} from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';

type Workspace = AppState['workspaces'][number];

const permissionOptions = [
  { value: 'read_only', label: '읽기 전용', description: '파일을 읽기만 합니다.' },
  { value: 'ask', label: '확인 후 실행', description: '파일을 바꾸기 전에 폰에서 물어봅니다.' },
  {
    value: 'auto_edit',
    label: '편집 자동 허용',
    description: '이 폴더의 파일은 묻지 않고 고칩니다. 명령 실행과 외부 발송은 항상 물어봅니다.',
  },
] satisfies { value: Workspace['permissionMode']; label: string; description: string }[];

export function WorkspaceList({ workspaces }: { workspaces: Workspace[] }) {
  return (
    <List variant="card" aria-label="등록한 폴더">
      {workspaces.map((workspace) => (
        <WorkspaceRow key={workspace.id} workspace={workspace} />
      ))}
    </List>
  );
}

function WorkspaceRow({ workspace }: { workspace: Workspace }) {
  const [open, setOpen] = useState<'edit' | 'remove'>();
  const remove = useAction(() => unwrap(desktop.removeWorkspace({ id: workspace.id })));
  const close = () => setOpen(undefined);
  const permission = permissionOptions.find(({ value }) => value === workspace.permissionMode);

  return (
    <>
      <WorkspaceTile
        name={workspace.name}
        path={workspace.path}
        status={workspace.missing ? 'attention' : 'connected'}
        statusLabel={workspace.missing ? '찾을 수 없음' : (permission?.label ?? '')}
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton label={`${workspace.name} 메뉴`} icon={<DotsThreeIcon weight="bold" />} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                icon={<PencilSimpleIcon weight="bold" />}
                onSelect={() => setOpen('edit')}
              >
                이름과 권한 바꾸기
              </DropdownMenuItem>
              <DropdownMenuItem
                tone="danger"
                icon={<TrashIcon weight="bold" />}
                onSelect={() => setOpen('remove')}
              >
                등록 해제
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <Dialog open={open === 'edit'} onOpenChange={(isOpen) => !isOpen && close()}>
        <EditDialog workspace={workspace} onDone={close} />
      </Dialog>
      <AlertDialog open={open === 'remove'} onOpenChange={(isOpen) => !isOpen && close()}>
        <AlertDialogContent
          title={`'${workspace.name}' 등록을 해제할까요?`}
          description={`폴더와 파일은 그대로 남고, ${appName}이 이 폴더에서 작업할 수 없게 됩니다.`}
          cancelLabel="취소"
          actionLabel="등록 해제"
          tone="danger"
          onAction={remove.run}
        />
      </AlertDialog>
    </>
  );
}

function EditDialog({ workspace, onDone }: { workspace: Workspace; onDone: () => void }) {
  const [name, setName] = useState(workspace.name);
  const [permissionMode, setPermissionMode] = useState(workspace.permissionMode);
  const save = useAction(async () => {
    await unwrap(desktop.updateWorkspace({ id: workspace.id, name, permissionMode }));
    onDone();
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    save.run();
  };
  return (
    <DialogContent title="이름과 권한 바꾸기" description={workspace.path} closeLabel="닫기">
      <form className="flex flex-col gap-5" onSubmit={submit}>
        <TextField
          label="이름"
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          required
        />
        <RadioGroup
          label="기본 권한"
          options={permissionOptions}
          value={permissionMode}
          onValueChange={(value) => {
            const selected = permissionOptions.find((option) => option.value === value);
            if (selected) setPermissionMode(selected.value);
          }}
        />
        <Button type="submit" size="lg" loading={save.pending} disabled={name.trim() === ''}>
          저장
        </Button>
      </form>
    </DialogContent>
  );
}
