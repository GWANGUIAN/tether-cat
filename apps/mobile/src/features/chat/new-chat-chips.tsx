import { CaretDownIcon, FolderIcon, PlugsIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import {
  ConnectorSwitches,
  type ConnectorSwitchesProps,
  models,
  type NewChatChoice,
  permissionLabel,
  permissionOptionsFor,
} from '@tethercat/chat';
import type { Snapshot } from '@tethercat/protocol';
import {
  Button,
  ClaudeIcon,
  RadioGroup,
  type RadioOption,
  Sheet,
  SheetContent,
} from '@tethercat/ui';
import { type ReactNode, useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { t } from '../../messages/index.js';

/** Radix는 빈 문자열을 값으로 쓸 수 없습니다. */
const NONE = 'none';

const modelOptions = models.map(({ value = NONE, ...rest }) => ({ value, ...rest }));

export interface NewChatChipsProps {
  workspaces: Snapshot['workspaces'];
  connectors: Snapshot['connectors'];
  pc: Snapshot['pc'] | undefined;
  choice: NewChatChoice;
  onChange: (choice: NewChatChoice) => void;
}

/** 첫 메시지를 보내기 전에 폴더, 권한, 모델, 연동을 고르는 작은 버튼입니다. */
export function NewChatChips({ workspaces, connectors, pc, choice, onChange }: NewChatChipsProps) {
  const permissionOptions = permissionOptionsFor(pc);
  const folder = workspaces.find(({ id }) => id === choice.workspaceId);
  const model = models.find(({ value }) => value === choice.model);
  return (
    <div className="flex flex-wrap gap-2 px-1">
      <ChoiceChip
        title={t('chat.working-folder')}
        icon={<FolderIcon weight="fill" />}
        text={folder?.name ?? t('chat.no-folder')}
        options={[
          {
            value: NONE,
            label: t('chat.no-folder'),
            description: t('chat.just-chat-or-work'),
          },
          ...workspaces.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        value={folder?.id ?? NONE}
        onSelect={(value) => {
          const { workspaceId: _, ...rest } = choice;
          onChange(value === NONE ? rest : { ...rest, workspaceId: value });
        }}
      />
      <ChoiceChip
        title={t('chat.permission')}
        icon={<ShieldCheckIcon weight="fill" />}
        text={permissionLabel(choice.permissionMode)}
        options={permissionOptions}
        value={choice.permissionMode}
        onSelect={(value) => {
          const next = permissionOptions.find((option) => option.value === value);
          if (next) onChange({ ...choice, permissionMode: next.value });
        }}
      />
      <ChoiceChip
        title={t('chat.model')}
        icon={<ClaudeIcon />}
        text={model?.value === undefined ? t('chat.default-model') : model.label}
        options={modelOptions}
        value={model?.value ?? NONE}
        onSelect={(value) => {
          const { model: _, ...rest } = choice;
          const next = models.find((option) => option.value === value)?.value;
          onChange(next === undefined ? rest : { ...rest, model: next });
        }}
      />
      {/* 연동을 모르는 PC에는 보이지 않습니다. */}
      {connectors.length > 0 && (
        <ConnectorChip
          connectors={connectors}
          selected={choice.connectorIds}
          onChange={(connectorIds) => onChange({ ...choice, connectorIds })}
        />
      )}
    </div>
  );
}

function ConnectorChip(props: ConnectorSwitchesProps) {
  const { connectors, selected } = props;
  const [first, ...others] = connectors.filter(({ id }) => selected.includes(id));
  const text = !first
    ? t('chat.no-connectors')
    : others.length === 0
      ? first.name
      : t('chat.name-count-more', { name: first.name, count: others.length });
  return (
    <SheetChip title={t('chat.connectors')} icon={<PlugsIcon weight="fill" />} text={text}>
      {() => <ConnectorSwitches {...props} />}
    </SheetChip>
  );
}

function ChoiceChip({
  title,
  icon,
  text,
  options,
  value,
  onSelect,
}: {
  title: string;
  icon: ReactNode;
  text: string;
  options: readonly RadioOption[];
  value: string;
  onSelect: (value: string) => void;
}) {
  return (
    <SheetChip title={title} icon={icon} text={text}>
      {(close) => (
        <RadioGroup
          label={title}
          hideLabel
          options={options}
          value={value}
          onValueChange={(next) => {
            onSelect(next);
            close();
          }}
        />
      )}
    </SheetChip>
  );
}

/** 누르면 고르는 판이 열리는 작은 버튼입니다. */
function SheetChip({
  title,
  icon,
  text,
  children,
}: {
  title: string;
  icon: ReactNode;
  text: string;
  children: (close: () => void) => ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  useBack(isOpen, () => setIsOpen(false));
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        icon={icon}
        aria-label={`${title}: ${text}`}
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
      >
        {text}
        <CaretDownIcon weight="bold" aria-hidden className="ml-1 inline size-3.5" />
      </Button>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent title={title} closeLabel={t('chat.close')}>
          {children(() => setIsOpen(false))}
        </SheetContent>
      </Sheet>
    </>
  );
}
