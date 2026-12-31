import { DesktopTowerIcon, PlusIcon } from '@phosphor-icons/react';
import { ListItem, PcListItem } from '@tethercat/ui';
import { MAX_PCS, type Pc } from './pc.js';
import { usePcName, usePcStatus } from './pc-status.js';
import { usePcs } from './pcs-context.js';
import { t } from '../../messages/index.js';

/** 등록한 PC 한 대입니다. */
export function PcItem({
  pc,
  selected = false,
  isManaging = false,
  onSelect,
}: {
  pc: Pc;
  selected?: boolean;
  /** PC 관리의 목록이면 확인할 일을 빼고 다음 화면이 있다고 표시합니다. */
  isManaging?: boolean;
  onSelect: () => void;
}) {
  const name = usePcName(pc);
  const { state, text, waiting } = usePcStatus(pc);
  return (
    <PcListItem
      name={name}
      state={state}
      statusText={text}
      waitingText={!isManaging && waiting > 0 ? t('pcs.waiting-for-you', { waiting }) : undefined}
      selected={selected}
      chevron={isManaging}
      onSelect={onSelect}
    />
  );
}

export function AddPcItem() {
  const { pcs, add } = usePcs();
  const isFull = pcs.length >= MAX_PCS;
  return (
    <ListItem
      title={t('pcs.connect-another-pc')}
      disabled={isFull}
      leading={<PlusIcon aria-hidden weight="bold" className="size-6" />}
      onSelect={add}
      {...(isFull && {
        description: t('pcs.you-can-connect-up', { max: MAX_PCS }),
      })}
    />
  );
}

/** PC가 한 대면 설정에서 바로 관리하므로 필요하지 않습니다. */
export function ManagePcsItem() {
  const { pcs, openPanel } = usePcs();
  if (pcs.length === 1) return null;
  return (
    <ListItem
      title={t('pcs.manage-pcs')}
      description={t('pcs.rename-or-remove-connections')}
      meta={t('pcs.count-pcs', { count: pcs.length })}
      leading={<DesktopTowerIcon aria-hidden className="size-6" />}
      chevron
      onSelect={() => openPanel({ name: 'manage' })}
    />
  );
}
