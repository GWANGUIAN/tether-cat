import {
  CaretDownIcon,
  CheckIcon,
  FolderIcon,
  PlugsIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import { ConnectorSwitches, models, type NewChatChoice, permissionOptions } from '@tethercat/chat';
import { tr } from '@tethercat/i18n';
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
        title={tr('작업할 폴더', 'Working folder')}
        icon={<FolderIcon weight="fill" />}
        text={folder?.name ?? tr('폴더 없이', 'No folder')}
        options={[
          {
            label: tr('폴더 없이', 'No folder'),
            description: tr(
              '대화만 하거나 임시 폴더에서 작업해요',
              'Just chat, or work in a temporary folder',
            ),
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
          {tr('폴더 추가하거나 바꾸기', 'Add or change folders')}
        </DropdownMenuItem>
      </ChoiceMenu>
      <ChoiceMenu
        title={tr('권한', 'Permission')}
        icon={<ShieldCheckIcon weight="fill" />}
        text={
          permissionOptions.find(({ value }) => value === choice.permissionMode)?.label ??
          tr('권한', 'Permission')
        }
        options={permissionOptions.map(({ value, label, description }) => ({
          label,
          description,
          isSelected: value === choice.permissionMode,
          onSelect: () => onChange({ ...choice, permissionMode: value }),
        }))}
      />
      <ChoiceMenu
        title={tr('모델', 'Model')}
        icon={<ClaudeIcon />}
        text={model?.value === undefined ? tr('기본 모델', 'Default model') : model.label}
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
            title={tr('연동', 'Connectors')}
            icon={<PlugsIcon weight="fill" />}
            text={describeConnectors(connectors, choice.connectorIds)}
          />
        </DialogTrigger>
        <DialogContent title={tr('연동', 'Connectors')} closeLabel={tr('닫기', 'Close')}>
          <ConnectorSwitches
            connectors={connectors}
            selected={choice.connectorIds}
            onChange={(connectorIds) => onChange({ ...choice, connectorIds })}
          />
          <Button variant="secondary" size="sm" onClick={() => openSettings('connectors')}>
            {tr('연동 연결하기', 'Connect a service')}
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
  if (!first) return tr('연동 없이', 'No connectors');
  return others.length === 0
    ? first.name
    : tr(
        `${first.name} 외 ${String(others.length)}개`,
        `${first.name} + ${String(others.length)} more`,
      );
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
                  <span className="sr-only">{tr('선택함', 'Selected')}</span>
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
