import { DotsThreeIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { permissionLabel, permissionOptionsFor } from '@tethercat/chat';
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
import { t } from '../../../messages/index.js';

type Workspace = AppState['workspaces'][number];

/** 이 창과 PC 앱은 언제나 같은 버전입니다. */
const permissionOptions = permissionOptionsFor({ autoMode: true });

export function WorkspaceList({ workspaces }: { workspaces: Workspace[] }) {
  return (
    <List variant="card" aria-label={t('workspaces.added-folders')}>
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

  return (
    <>
      <WorkspaceTile
        name={workspace.name}
        path={workspace.path}
        status={workspace.missing ? 'attention' : 'connected'}
        statusLabel={
          workspace.missing ? t('workspaces.not-found') : permissionLabel(workspace.permissionMode)
        }
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                label={t('workspaces.name-menu', { name: workspace.name })}
                icon={<DotsThreeIcon weight="bold" />}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                icon={<PencilSimpleIcon weight="bold" />}
                onSelect={() => setOpen('edit')}
              >
                {t('workspaces.change-name-and-permission')}
              </DropdownMenuItem>
              <DropdownMenuItem
                tone="danger"
                icon={<TrashIcon weight="bold" />}
                onSelect={() => setOpen('remove')}
              >
                {t('workspaces.remove')}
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
          title={t('workspaces.remove-name', { name: workspace.name })}
          description={t('workspaces.folder-and-its-files-stay', { appName })}
          cancelLabel={t('workspaces.cancel')}
          actionLabel={t('workspaces.remove')}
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
      title={t('workspaces.change-name-and-permission')}
      description={workspace.path}
      closeLabel={t('workspaces.close')}
    >
      <form className="flex flex-col gap-5" onSubmit={submit}>
        <TextField
          label={t('workspaces.name')}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          required
        />
        <RadioGroup
          label={t('workspaces.default-permission')}
          options={permissionOptions}
          value={permissionMode}
          onValueChange={(value) => {
            const selected = permissionOptions.find((option) => option.value === value);
            if (selected) setPermissionMode(selected.value);
          }}
        />
        <Button type="submit" size="lg" loading={save.pending} disabled={name.trim() === ''}>
          {t('workspaces.save')}
        </Button>
      </form>
    </DialogContent>
  );
}
