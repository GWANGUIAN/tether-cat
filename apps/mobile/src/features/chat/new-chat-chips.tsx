import { CaretDownIcon, FolderIcon, PlugsIcon, ShieldCheckIcon } from '@phosphor-icons/react';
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
import { ConnectorSwitches, type ConnectorSwitchesProps } from '../connectors/index.js';
import { permissionOptions } from '../rooms/index.js';
import type { NewChatChoice } from './new-chat-options.js';

/** Radix는 빈 문자열을 값으로 쓸 수 없습니다. */
const NONE = 'none';

const models = [
  { value: NONE, label: '기본', description: 'Claude가 권하는 모델' },
  { value: 'opus', label: 'Opus', description: '어려운 일에 알맞고 한도를 많이 써요' },
  { value: 'sonnet', label: 'Sonnet', description: '대부분의 일에 알맞아요' },
  { value: 'haiku', label: 'Haiku', description: '간단한 일을 빠르게 해요' },
] as const;

export interface NewChatChipsProps {
  workspaces: Snapshot['workspaces'];
  connectors: Snapshot['connectors'];
  choice: NewChatChoice;
  onChange: (choice: NewChatChoice) => void;
}

/** 첫 메시지를 보내기 전에 폴더, 권한, 모델, 연동을 고르는 작은 버튼입니다. */
export function NewChatChips({ workspaces, connectors, choice, onChange }: NewChatChipsProps) {
  const folder = workspaces.find(({ id }) => id === choice.workspaceId);
  const model = models.find(({ value }) => value === (choice.model ?? NONE));
  return (
    <div className="flex flex-wrap gap-2 px-1">
      <ChoiceChip
        title="작업할 폴더"
        icon={<FolderIcon weight="fill" />}
        text={folder?.name ?? '폴더 없이'}
        options={[
          { value: NONE, label: '폴더 없이', description: '대화만 하거나 임시 폴더에서 작업해요' },
          ...workspaces.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        value={folder?.id ?? NONE}
        onSelect={(value) => {
          const { workspaceId: _, ...rest } = choice;
          onChange(value === NONE ? rest : { ...rest, workspaceId: value });
        }}
      />
      <ChoiceChip
        title="권한"
        icon={<ShieldCheckIcon weight="fill" />}
        text={
          permissionOptions.find(({ value }) => value === choice.permissionMode)?.label ?? '권한'
        }
        options={permissionOptions}
        value={choice.permissionMode}
        onSelect={(value) => {
          const next = permissionOptions.find((option) => option.value === value);
          if (next) onChange({ ...choice, permissionMode: next.value });
        }}
      />
      <ChoiceChip
        title="모델"
        icon={<ClaudeIcon />}
        text={model?.value === NONE ? '기본 모델' : (model?.label ?? '기본 모델')}
        options={models}
        value={model?.value ?? NONE}
        onSelect={(value) => {
          const { model: _, ...rest } = choice;
          const next = models.find((option) => option.value === value)?.value;
          onChange(next === undefined || next === NONE ? rest : { ...rest, model: next });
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
    ? '연동 없이'
    : others.length === 0
      ? first.name
      : `${first.name} 외 ${others.length}개`;
  return (
    <SheetChip title="연동" icon={<PlugsIcon weight="fill" />} text={text}>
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
        <SheetContent title={title} closeLabel="닫기">
          {children(() => setIsOpen(false))}
        </SheetContent>
      </Sheet>
    </>
  );
}
