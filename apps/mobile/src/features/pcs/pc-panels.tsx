import { ArrowLeftIcon, GearSixIcon } from '@phosphor-icons/react';
import { errorMessage } from '@tethercat/chat';
import { tr } from '@tethercat/protocol';
import {
  AlertDialog,
  AlertDialogContent,
  Button,
  IconButton,
  List,
  ListItem,
  Sheet,
  SheetContent,
  useToast,
} from '@tethercat/ui';
import { type RefObject, useRef } from 'react';
import { useBack } from '../../lib/back-stack.js';
import type { Pc } from './pc.js';
import { AddPcItem, PcItem } from './pc-list-items.js';
import { usePcName } from './pc-status.js';
import { type PcPanel, usePcs } from './pcs-context.js';
import { RenamePcForm } from './rename-pc-form.js';

export interface PcPanelsProps {
  panel: PcPanel | undefined;
  /** PC를 바꾸면 화면을 새로 그리므로, 시트를 닫은 뒤 여기로 초점을 옮깁니다. */
  switcher: RefObject<HTMLButtonElement | null>;
}

/** PC 선택, PC 관리, 이름 바꾸기, 연결 지우기입니다. */
export function PcPanels({ panel, switcher }: PcPanelsProps) {
  const { openPanel } = usePcs();
  const manageBack = useRef<HTMLButtonElement>(null);
  const from = panel && 'from' in panel ? panel.from : undefined;
  const isManaging = panel?.name === 'manage' || from === 'manage';
  const close = () => openPanel(from === 'manage' ? { name: 'manage' } : undefined);
  useBack(isManaging, () => openPanel(undefined));
  useBack(panel !== undefined && panel.name !== 'manage', close);
  const opened = panel && 'pc' in panel ? panel : undefined;
  return (
    <>
      {isManaging && <ManagePage back={manageBack} />}
      <ChooseSheet
        isOpen={panel?.name === 'choose'}
        onClose={close}
        // PC 관리로 넘어갔으면 그 화면에서 이어서 읽습니다.
        onClosed={() => (manageBack.current ?? switcher.current)?.focus()}
      />
      <Sheet
        open={opened?.name === 'pc' || opened?.name === 'rename'}
        onOpenChange={(open) => !open && close()}
      >
        {opened && <PcSheetContent {...opened} onClose={close} />}
      </Sheet>
      <AlertDialog open={opened?.name === 'remove'} onOpenChange={(open) => !open && close()}>
        {opened && <RemoveContent pc={opened.pc} />}
      </AlertDialog>
    </>
  );
}

function ChooseSheet({
  isOpen,
  onClose,
  onClosed,
}: {
  isOpen: boolean;
  onClose: () => void;
  /** 시트가 모두 사라진 뒤에 부릅니다. */
  onClosed: () => void;
}) {
  const { pcs, current, select, openPanel } = usePcs();
  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        title={tr('PC 선택', 'Choose a PC')}
        closeLabel={tr('닫기', 'Close')}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <List aria-label={tr('등록한 PC', 'Connected PCs')}>
          {pcs.map((pc) => (
            <PcItem
              key={pc.id}
              pc={pc}
              selected={pc === current}
              onSelect={() => {
                onClose();
                select(pc);
              }}
            />
          ))}
        </List>
        <List className="mt-2" aria-label={tr('PC 추가와 관리', 'Add and manage PCs')}>
          <AddPcItem />
          <ListItem
            title={tr('PC 관리', 'Manage PCs')}
            description={tr('이름을 바꾸거나 연결을 지워요', 'Rename or remove connections')}
            leading={<GearSixIcon aria-hidden className="size-6" />}
            chevron
            onSelect={() => openPanel({ name: 'manage' })}
          />
        </List>
      </SheetContent>
    </Sheet>
  );
}

function ManagePage({ back }: { back: RefObject<HTMLButtonElement | null> }) {
  const { pcs, openPanel } = usePcs();
  return (
    <div className="fixed inset-0 z-10 flex flex-col overflow-y-auto bg-bg pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <header className="flex items-center gap-1 px-2 py-2">
        <IconButton
          ref={back}
          label={tr('뒤로', 'Back')}
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={() => openPanel(undefined)}
        />
        <h2 className="text-title font-bold">{tr('PC 관리', 'Manage PCs')}</h2>
      </header>
      <div className="flex flex-col gap-4 px-4 pb-6">
        <List variant="card" aria-label={tr('등록한 PC', 'Connected PCs')}>
          {pcs.map((pc) => (
            <PcItem
              key={pc.id}
              pc={pc}
              isManaging
              onSelect={() => openPanel({ name: 'pc', pc, from: 'manage' })}
            />
          ))}
        </List>
        <List variant="card" aria-label={tr('PC 추가', 'Add PC')}>
          <AddPcItem />
        </List>
      </div>
    </div>
  );
}

function PcSheetContent({
  name: view,
  pc,
  from,
  onClose,
}: {
  name: 'pc' | 'rename' | 'remove';
  pc: Pc;
  from?: 'manage';
  onClose: () => void;
}) {
  const { openPanel } = usePcs();
  const name = usePcName(pc);
  return (
    <SheetContent
      title={view === 'pc' ? name : tr('PC 이름 바꾸기', 'Rename PC')}
      closeLabel={tr('닫기', 'Close')}
    >
      <div className="flex flex-col gap-3">
        <RenamePcForm pc={pc} submitLabel={tr('저장', 'Save')} onDone={onClose} />
        {view === 'pc' && (
          <Button
            variant="ghost"
            className="text-danger-strong"
            onClick={() => openPanel({ name: 'remove', pc, ...(from && { from }) })}
          >
            {tr('이 폰에서 연결 지우기', 'Remove from this phone')}
          </Button>
        )}
      </div>
    </SheetContent>
  );
}

function RemoveContent({ pc }: { pc: Pc }) {
  const { pcs, remove } = usePcs();
  const name = usePcName(pc);
  const toast = useToast();
  return (
    <AlertDialogContent
      title={tr(`‘${name}’ 연결을 지울까요?`, `Remove the connection to “${name}”?`)}
      description={
        pcs.length > 1
          ? tr(
              '이 폰에 저장된 이 PC의 대화와 아직 보내지 못한 메시지가 지워집니다. PC에 있는 대화는 남습니다. 다른 PC의 연결과 대화는 그대로입니다.',
              'This PC’s chats saved on this phone and any unsent messages are deleted. Chats on the PC stay. Other PCs and their chats aren’t affected.',
            )
          : tr(
              '이 폰에 저장된 대화와 아직 보내지 못한 메시지가 지워집니다. PC에 있는 대화는 남지만, 다시 연결할 때까지 이 폰에서 보거나 승인할 수 없습니다.',
              'Chats saved on this phone and any unsent messages are deleted. Chats on your PC stay, but you can’t view or approve anything on this phone until you connect again.',
            )
      }
      cancelLabel={tr('취소', 'Cancel')}
      actionLabel={tr('지우기', 'Remove')}
      tone="danger"
      onAction={() =>
        void remove(pc).catch((error: unknown) =>
          toast({ title: errorMessage(error), tone: 'danger' }),
        )
      }
    />
  );
}
