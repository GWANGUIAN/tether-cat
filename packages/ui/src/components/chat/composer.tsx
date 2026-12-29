import {
  ArrowUpIcon,
  CaretUpIcon,
  CloudSlashIcon,
  FileIcon,
  InfoIcon,
  LightningIcon,
  MicrophoneIcon,
  PaperclipIcon,
  StopIcon,
  XIcon,
} from '@phosphor-icons/react';
import { ContextMenu } from 'radix-ui';
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { cn } from '../../lib/cn.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../dropdown-menu.js';
import { IconButton } from '../icon-button.js';
import { menuItemClass, menuSurfaceClass } from '../menu-style.js';
import { Spinner } from '../spinner.js';

export interface ComposerAttachment {
  id: string;
  name: string;
  /** 사진의 작은 미리보기입니다. 없으면 파일 아이콘을 보여 줍니다. */
  preview?: ReactNode;
  /** 보낼 준비를 하는 중입니다. */
  loading?: boolean;
}

export interface ComposerLabels {
  input: string;
  placeholder: string;
  attach: string;
  send: string;
  /** 실행 중에 길게 누르면 나오는 선택지입니다. 예: "지금 바로 반영" */
  sendNow: string;
  /** 있으면 실행 중에 보내기 옆에 선택지를 여는 버튼이 보입니다. 길게 누르기 어려운 PC에서 씁니다. */
  sendOptions?: string;
  stop: string;
  stopping: string;
  startVoice: string;
  stopVoice: string;
  attachments: string;
  getRemoveAttachment: (name: string) => string;
}

export interface ComposerProps {
  value: string;
  onValueChange: (value: string) => void;
  onSend: () => void;
  labels: ComposerLabels;
  /** 실행 중일 때만 넣습니다. 글이 비어 있으면 중단 버튼이 보입니다. */
  run?: { stopping: boolean; onStop: () => void; onSendNow: () => void } | undefined;
  attachments?: readonly ComposerAttachment[];
  onAttach?: () => void;
  /** 있으면 첨부 버튼이 `onAttach` 대신 이 메뉴를 엽니다. `DropdownMenuItem`을 넣습니다. */
  attachMenu?: ReactNode;
  onRemoveAttachment?: (id: string) => void;
  /** 음성 입력을 쓸 수 있을 때만 넣습니다. */
  voice?: { listening: boolean; onToggle: () => void } | undefined;
  /** 입력창 위의 한 줄 안내입니다. */
  hint?: { kind: 'info' | 'offline'; text: string } | undefined;
  /** 폴더와 권한 선택, 화면 밖의 승인 요청처럼 입력창 위에 놓는 것입니다. */
  above?: ReactNode;
  /** 키보드가 있는 PC에서 Enter로 보냅니다. 폰에서는 Enter가 줄바꿈입니다. */
  sendOnEnter?: boolean;
  /** 복사한 파일이나 화면을 붙여 넣으면 부릅니다. */
  onPasteFiles?: (files: File[]) => void;
  /** 입력창입니다. 앱이 초점을 옮길 때 씁니다. */
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  className?: string;
}

export function Composer({
  value,
  onValueChange,
  onSend,
  labels,
  run,
  attachments = [],
  onAttach,
  attachMenu,
  onRemoveAttachment,
  voice,
  hint,
  above,
  sendOnEnter = false,
  onPasteFiles,
  inputRef,
  className,
}: ComposerProps) {
  const isPreparing = attachments.some((attachment) => attachment.loading);
  const hasContent = value.trim() !== '' || attachments.length > 0;
  const canSend = hasContent && !isPreparing;

  const ownRef = useRef<HTMLTextAreaElement>(null);
  const input = inputRef ?? ownRef;
  useLayoutEffect(() => {
    const element = input.current;
    // 내용에 맞춰 늘어나는 CSS(field-sizing)를 모르는 아이폰에서는 높이를 직접 맞춥니다.
    if (element?.value !== value || CSS.supports('field-sizing', 'content')) return;
    element.style.height = 'auto';
    element.style.height = `${String(element.scrollHeight)}px`;
  }, [input, value]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!sendOnEnter || event.key !== 'Enter' || event.shiftKey) return;
    // 한글을 조합하는 중의 Enter는 글자를 확정할 뿐입니다. 229는 조합 중임을 알리는 옛 방식입니다.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!canSend) return;
    if (run && (event.ctrlKey || event.metaKey)) run.onSendNow();
    else onSend();
  };

  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      {above}
      {hint && <Hint {...hint} />}
      <div className="rounded-control bg-surface-strong p-1 outline-2 -outline-offset-2 outline-transparent transition-[outline-color] focus-within:outline-focus">
        {attachments.length > 0 && (
          <ul aria-label={labels.attachments} className="flex flex-wrap gap-1.5 px-1.5 pt-1.5 pb-1">
            {attachments.map((attachment) => (
              <AttachmentChip
                key={attachment.id}
                attachment={attachment}
                removeLabel={labels.getRemoveAttachment(attachment.name)}
                onRemove={onRemoveAttachment}
              />
            ))}
          </ul>
        )}
        <div className="flex items-end gap-0.5">
          {onAttach && (
            <IconButton
              label={labels.attach}
              icon={<PaperclipIcon />}
              className="hover:bg-text/8"
              onClick={onAttach}
            />
          )}
          {attachMenu !== undefined && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton
                  label={labels.attach}
                  icon={<PaperclipIcon />}
                  className="hover:bg-text/8"
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top">
                {attachMenu}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <textarea
            data-default-focus
            ref={input}
            rows={1}
            aria-label={labels.input}
            placeholder={labels.placeholder}
            value={value}
            onChange={(event) => {
              onValueChange(event.target.value);
            }}
            onKeyDown={handleKeyDown}
            onPaste={(event) => {
              const files = [...event.clipboardData.files];
              // 글과 함께 복사한 그림은 글로 붙여 넣습니다.
              if (
                !onPasteFiles ||
                files.length === 0 ||
                event.clipboardData.types.includes('text/plain')
              )
                return;
              event.preventDefault();
              onPasteFiles(files);
            }}
            enterKeyHint={sendOnEnter ? 'send' : 'enter'}
            className={cn(
              'field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent py-[calc((44px-1lh)/2)] text-chat outline-none placeholder:text-text-muted compact:min-h-9 compact:py-[calc((36px-1lh)/2)]',
              !onAttach && attachMenu === undefined && 'pl-3.5',
            )}
          />
          <MainButton
            hasContent={hasContent}
            canSend={canSend}
            onSend={onSend}
            run={run}
            voice={voice}
            labels={labels}
          />
        </div>
      </div>
    </div>
  );
}

function MainButton({
  hasContent,
  canSend,
  onSend,
  run,
  voice,
  labels,
}: Pick<ComposerProps, 'onSend' | 'run' | 'voice' | 'labels'> & {
  hasContent: boolean;
  canSend: boolean;
}) {
  if (voice?.listening) {
    return (
      <IconButton
        label={labels.stopVoice}
        variant="primary"
        icon={<MicrophoneIcon weight="fill" className="motion-breathe" />}
        onClick={voice.onToggle}
      />
    );
  }
  if (hasContent) {
    return (
      <>
        {run && labels.sendOptions !== undefined && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                label={labels.sendOptions}
                icon={<CaretUpIcon weight="bold" />}
                className="hover:bg-text/8"
                disabled={!canSend}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top">
              <DropdownMenuItem icon={<LightningIcon />} onSelect={run.onSendNow}>
                {labels.sendNow}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <SendButton canSend={canSend} onSend={onSend} run={run} labels={labels} />
      </>
    );
  }
  if (run) {
    return (
      <IconButton
        label={run.stopping ? labels.stopping : labels.stop}
        variant="primary"
        icon={run.stopping ? <Spinner size="sm" /> : <StopIcon weight="fill" />}
        onClick={run.onStop}
        disabled={run.stopping}
        className="bg-text text-bg hover:bg-text/85 disabled:opacity-100"
      />
    );
  }
  if (voice) {
    return (
      <IconButton
        label={labels.startVoice}
        icon={<MicrophoneIcon />}
        className="hover:bg-text/8"
        onClick={voice.onToggle}
      />
    );
  }
  return <SendButton canSend={false} onSend={onSend} run={undefined} labels={labels} />;
}

function SendButton({
  canSend,
  onSend,
  run,
  labels,
}: Pick<ComposerProps, 'onSend' | 'run' | 'labels'> & { canSend: boolean }) {
  // 길게 눌러 메뉴를 연 손가락을 떼면 click이 이어집니다. 그때 보내지 않도록 막습니다.
  const isMenuOpen = useRef(false);
  return (
    <ContextMenu.Root
      onOpenChange={(isOpen) => {
        isMenuOpen.current = isOpen;
      }}
    >
      <ContextMenu.Trigger asChild disabled={!run || !canSend}>
        <IconButton
          label={labels.send}
          variant="primary"
          icon={<ArrowUpIcon weight="bold" />}
          disabled={!canSend}
          // 버튼을 눌러도 입력창에서 포커스가 떠나지 않아 폰의 키보드가 닫히지 않습니다.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (!isMenuOpen.current) onSend();
          }}
        />
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content collisionPadding={12} className={cn(menuSurfaceClass, 'min-w-52')}>
          <ContextMenu.Item className={menuItemClass} onSelect={() => run?.onSendNow()}>
            <LightningIcon aria-hidden className="size-5 text-text-muted" />
            {labels.sendNow}
          </ContextMenu.Item>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function Hint({ kind, text }: { kind: 'info' | 'offline'; text: string }) {
  const Icon = kind === 'offline' ? CloudSlashIcon : InfoIcon;
  return (
    <p className="flex items-start gap-1.5 px-3 text-caption text-text-muted">
      <span className="flex h-[1lh] shrink-0 items-center">
        <Icon weight="bold" aria-hidden className="size-4" />
      </span>
      <span className="min-w-0">{text}</span>
    </p>
  );
}

function AttachmentChip({
  attachment,
  removeLabel,
  onRemove,
}: {
  attachment: ComposerAttachment;
  removeLabel: string;
  onRemove: ((id: string) => void) | undefined;
}) {
  return (
    <li className="flex min-h-9 max-w-full items-center gap-2 rounded-md bg-raised pl-2.5 text-caption font-medium">
      {attachment.loading ? (
        <Spinner size="sm" />
      ) : attachment.preview !== undefined ? (
        <span className="my-1 -ml-1.5 size-9 shrink-0 overflow-hidden rounded-sm">
          {attachment.preview}
        </span>
      ) : (
        <FileIcon weight="fill" aria-hidden className="size-4.5 shrink-0 text-text-muted" />
      )}
      <span className="min-w-0 py-1.5">{attachment.name}</span>
      {onRemove && (
        <IconButton
          size="sm"
          label={removeLabel}
          icon={<XIcon weight="bold" />}
          className="[&>svg]:size-3.5"
          onClick={() => {
            onRemove(attachment.id);
          }}
        />
      )}
    </li>
  );
}
