import {
  CaretDownIcon,
  CheckIcon,
  FolderIcon,
  PlugsIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import { ConnectorSwitches, models, type NewChatChoice, permissionOptions } from '@tethercat/chat';
import type { Snapshot } from '@tethercat/protocol';
import {
  Button,
  type ButtonProps,
  ClaudeIcon,
  Dialog,
  DialogContent,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@tethercat/ui';
import type { ReactNode } from 'react';
import { openSettings } from '../../lib/navigation.js';
import { t } from '../../../messages/index.js';

export interface NewChatChoicesProps {
  workspaces: Snapshot['workspaces'];
  connectors: Snapshot['connectors'];
  choice: NewChatChoice;
  onChange: (choice: NewChatChoice) => void;
}

/** 첫 메시지를 보내기 전에 폴더, 권한, 모델, 연동을 고릅니다. */
export function NewChatChoices({ workspaces, connectors, choice, onChange }: NewChatChoicesProps) {
  const folder = workspaces.find(({ id }) => id === choice.workspaceId);
  const model = models.find(({ value }) => value === choice.model);
  const withoutFolder = () => {
    const { workspaceId: _workspaceId, ...rest } = choice;
    onChange(rest);
  };
  return (
    <div className="flex flex-wrap justify-center gap-1">
      <ChoiceMenu
        title={t('chat.working-folder')}
        icon={<FolderIcon weight="fill" />}
        text={folder?.name ?? t('chat.no-folder')}
        options={[
          {
            label: t('chat.no-folder'),
            description: t('chat.just-chat-or-work'),
            isSelected: !folder,
            onSelect: withoutFolder,
          },
          ...workspaces.map(({ id, name }) => ({
            label: name,
            isSelected: id === folder?.id,
            onSelect: () => onChange({ ...choice, workspaceId: id }),
          })),
        ]}
      >
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={<FolderIcon />} onSelect={() => openSettings('workspaces')}>
          {t('chat.add-or-change-folders')}
        </DropdownMenuItem>
      </ChoiceMenu>
      <ChoiceMenu
        title={t('chat.permission')}
        icon={<ShieldCheckIcon weight="fill" />}
        text={
          permissionOptions.find(({ value }) => value === choice.permissionMode)?.label ??
          t('chat.permission')
        }
        options={permissionOptions.map(({ value, label, description }) => ({
          label,
          description,
          isSelected: value === choice.permissionMode,
          onSelect: () => onChange({ ...choice, permissionMode: value }),
        }))}
      />
      <ChoiceMenu
        title={t('chat.model')}
        icon={<ClaudeIcon />}
        text={model?.value === undefined ? t('chat.default-model') : model.label}
        options={models.map(({ value, label, description }) => ({
          label,
          description,
          isSelected: value === model?.value,
          onSelect: () => {
            const { model: _model, ...rest } = choice;
            onChange(value === undefined ? rest : { ...rest, model: value });
          },
        }))}
      />
      <Dialog>
        <DialogTrigger asChild>
          <ChoiceButton
            title={t('chat.connectors')}
            icon={<PlugsIcon weight="fill" />}
            text={describeConnectors(connectors, choice.connectorIds)}
          />
        </DialogTrigger>
        <DialogContent title={t('chat.connectors')} closeLabel={t('chat.close')}>
          <ConnectorSwitches
            connectors={connectors}
            selected={choice.connectorIds}
            onChange={(connectorIds) => onChange({ ...choice, connectorIds })}
          />
          <Button variant="secondary" size="sm" onClick={() => openSettings('connectors')}>
            {t('chat.connect-service')}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function describeConnectors(
  connectors: Snapshot['connectors'],
  selected: readonly string[],
): string {
  const [first, ...others] = connectors.filter(({ id }) => selected.includes(id));
  if (!first) return t('chat.no-connectors');
  return others.length === 0
    ? first.name
    : t('chat.name-count-more', { name: first.name, count: others.length });
}

interface Option {
  label: string;
  description?: string | undefined;
  isSelected: boolean;
  onSelect: () => void;
}

function ChoiceMenu({
  title,
  icon,
  text,
  options,
  children,
}: {
  title: string;
  icon: ReactNode;
  text: string;
  options: readonly Option[];
  children?: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <ChoiceButton title={title} icon={icon} text={text} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {options.map(({ label, description, isSelected, onSelect }) => (
          <DropdownMenuItem
            key={label}
            onSelect={onSelect}
            {...(isSelected && {
              meta: (
                <>
                  <CheckIcon weight="bold" aria-hidden className="size-4 text-primary-strong" />
                  <span className="sr-only">{t('chat.selected')}</span>
                </>
              ),
            })}
          >
            <span className="block">{label}</span>
            {description !== undefined && (
              <span className="block text-caption text-text-muted">{description}</span>
            )}
          </DropdownMenuItem>
        ))}
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ChoiceButton({
  title,
  text,
  ...props
}: Omit<ButtonProps, 'title' | 'children'> & { title: string; text: string }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={`${title}: ${text}`}
      className="font-medium text-text-muted"
      {...props}
    >
      {text}
      <CaretDownIcon weight="bold" aria-hidden className="ml-1 inline size-3" />
    </Button>
  );
}
