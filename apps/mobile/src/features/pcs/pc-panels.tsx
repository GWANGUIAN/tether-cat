import { ArrowLeftIcon, GearSixIcon } from '@phosphor-icons/react';
import { errorMessage } from '@tethercat/chat';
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
import { t } from '../../messages/index.js';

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
        title={t('pcs.choose-pc')}
        closeLabel={t('pcs.close')}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <List aria-label={t('pcs.connected-pcs')}>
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
        <List className="mt-2" aria-label={t('pcs.add-and-manage-pcs')}>
          <AddPcItem />
          <ListItem
            title={t('pcs.manage-pcs')}
            description={t('pcs.rename-or-remove-connections')}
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
          label={t('pcs.back')}
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={() => openPanel(undefined)}
        />
        <h2 className="text-title font-bold">{t('pcs.manage-pcs')}</h2>
      </header>
      <div className="flex flex-col gap-4 px-4 pb-6">
        <List variant="card" aria-label={t('pcs.connected-pcs')}>
          {pcs.map((pc) => (
            <PcItem
              key={pc.id}
              pc={pc}
              isManaging
              onSelect={() => openPanel({ name: 'pc', pc, from: 'manage' })}
            />
          ))}
        </List>
        <List variant="card" aria-label={t('pcs.add-pc')}>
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
    <SheetContent title={view === 'pc' ? name : t('pcs.rename-pc')} closeLabel={t('pcs.close')}>
      <div className="flex flex-col gap-3">
        <RenamePcForm pc={pc} submitLabel={t('pcs.save')} onDone={onClose} />
        {view === 'pc' && (
          <Button
            variant="ghost"
            className="text-danger-strong"
            onClick={() => openPanel({ name: 'remove', pc, ...(from && { from }) })}
          >
            {t('pcs.remove-from-this-phone')}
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
      title={t('pcs.remove-connection-to-name', { name })}
      description={
        pcs.length > 1 ? t('pcs.this-pcs-chats-saved') : t('pcs.chats-saved-on-this-phone')
      }
      cancelLabel={t('pcs.cancel')}
      actionLabel={t('pcs.remove')}
      tone="danger"
      onAction={() =>
        void remove(pc).catch((error: unknown) =>
          toast({ title: errorMessage(error), tone: 'danger' }),
        )
      }
    />
  );
}
