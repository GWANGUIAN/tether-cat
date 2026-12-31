import { DesktopTowerIcon, PlusIcon } from '@phosphor-icons/react';
import { plural, tr } from '@tethercat/protocol';
import { ListItem, PcListItem } from '@tethercat/ui';
import { MAX_PCS, type Pc } from './pc.js';
import { usePcName, usePcStatus } from './pc-status.js';
import { usePcs } from './pcs-context.js';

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
      waitingText={
        !isManaging && waiting > 0
          ? tr(`확인할 일 ${waiting}`, `${waiting} waiting for you`)
          : undefined
      }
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
      title={tr('다른 PC 연결', 'Connect another PC')}
      disabled={isFull}
      leading={<PlusIcon aria-hidden weight="bold" className="size-6" />}
      onSelect={add}
      {...(isFull && {
        description: tr(
          `PC는 ${MAX_PCS}대까지 연결할 수 있어요. 안 쓰는 PC의 연결을 지워 주세요.`,
          `You can connect up to ${MAX_PCS} PCs. Remove one you don’t use.`,
        ),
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
      title={tr('PC 관리', 'Manage PCs')}
      description={tr('이름을 바꾸거나 연결을 지워요', 'Rename or remove connections')}
      meta={tr(`${pcs.length}대`, plural(pcs.length, 'PC'))}
      leading={<DesktopTowerIcon aria-hidden className="size-6" />}
      chevron
      onSelect={() => openPanel({ name: 'manage' })}
    />
  );
}
