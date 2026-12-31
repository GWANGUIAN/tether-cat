import { DotsThreeIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { tr } from '@tethercat/protocol';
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
  {
    value: 'read_only',
    label: tr('읽기 전용', 'Read-only'),
    description: tr('파일을 읽기만 합니다.', 'Only reads files.'),
  },
  {
    value: 'ask',
    label: tr('확인 후 실행', 'Ask first'),
    description: tr('파일을 바꾸기 전에 물어봅니다.', 'Asks before changing files.'),
  },
  {
    value: 'auto_edit',
    label: tr('편집 자동 허용', 'Auto-accept edits'),
    description: tr(
      '이 폴더의 파일은 묻지 않고 고칩니다. 명령 실행과 외부 발송은 항상 물어봅니다.',
      'Edits files in this folder without asking. Always asks before running commands or sending anything out.',
    ),
  },
] satisfies { value: Workspace['permissionMode']; label: string; description: string }[];

export function WorkspaceList({ workspaces }: { workspaces: Workspace[] }) {
  return (
    <List variant="card" aria-label={tr('등록한 폴더', 'Added folders')}>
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
        statusLabel={
          workspace.missing ? tr('찾을 수 없음', 'Not found') : (permission?.label ?? '')
        }
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                label={tr(`${workspace.name} 메뉴`, `${workspace.name} menu`)}
                icon={<DotsThreeIcon weight="bold" />}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                icon={<PencilSimpleIcon weight="bold" />}
                onSelect={() => setOpen('edit')}
              >
                {tr('이름과 권한 바꾸기', 'Change name and permission')}
              </DropdownMenuItem>
              <DropdownMenuItem
                tone="danger"
                icon={<TrashIcon weight="bold" />}
                onSelect={() => setOpen('remove')}
              >
                {tr('등록 해제', 'Remove')}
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
          title={tr(`'${workspace.name}' 등록을 해제할까요?`, `Remove “${workspace.name}”?`)}
          description={tr(
            `폴더와 파일은 그대로 남고, ${appName}이 이 폴더에서 작업할 수 없게 됩니다.`,
            `The folder and its files stay, but ${appName} can no longer work in it.`,
          )}
          cancelLabel={tr('취소', 'Cancel')}
          actionLabel={tr('등록 해제', 'Remove')}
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
    <DialogContent
      title={tr('이름과 권한 바꾸기', 'Change name and permission')}
      description={workspace.path}
      closeLabel={tr('닫기', 'Close')}
    >
      <form className="flex flex-col gap-5" onSubmit={submit}>
        <TextField
          label={tr('이름', 'Name')}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          required
        />
        <RadioGroup
          label={tr('기본 권한', 'Default permission')}
          options={permissionOptions}
          value={permissionMode}
          onValueChange={(value) => {
            const selected = permissionOptions.find((option) => option.value === value);
            if (selected) setPermissionMode(selected.value);
          }}
        />
        <Button type="submit" size="lg" loading={save.pending} disabled={name.trim() === ''}>
          {tr('저장', 'Save')}
        </Button>
      </form>
    </DialogContent>
  );
}
