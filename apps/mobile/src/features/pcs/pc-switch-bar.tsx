import { tr } from '@tethercat/protocol';
import { PcSwitcher } from '@tethercat/ui';
import type { Ref } from 'react';
import { ConnectionBanner, type ConnectionSummary } from '../connection/index.js';
import { usePcName, usePcStatus, useWaitingCount } from './pc-status.js';
import { usePcs } from './pcs-context.js';

export interface PcSwitchBarProps {
  connection: ConnectionSummary;
  /** PC를 바꾼 뒤 화면 낭독기가 이어서 읽을 자리입니다. */
  ref?: Ref<HTMLButtonElement> | undefined;
}

/** 화면 맨 위의 연결 안내입니다. PC가 여러 대면 지금 PC의 이름도 보이고, 누르면 바꿀 수 있습니다. */
export function PcSwitchBar({ connection, ref }: PcSwitchBarProps) {
  const { pcs, current, openPanel } = usePcs();
  const name = usePcName(current);
  const status = usePcStatus(current);
  const waiting = useWaitingCount(pcs.filter((pc) => pc !== current));
  if (pcs.length === 1) {
    return (
      // 안내가 나타나도 목록이 밀리지 않게 자리를 비워 둡니다.
      <div className="min-h-10">
        <ConnectionBanner summary={connection} />
      </div>
    );
  }
  return (
    <PcSwitcher
      ref={ref}
      name={name}
      actionLabel={tr('PC 바꾸기', 'Switch PC')}
      state={status.state}
      statusText={status.text}
      noticeable={connection.isNoticeable}
      others={{
        count: waiting,
        label: tr(`다른 PC에 확인할 일 ${waiting}개`, `${waiting} waiting for you on other PCs`),
      }}
      onOpen={() => openPanel({ name: 'choose' })}
    />
  );
}
