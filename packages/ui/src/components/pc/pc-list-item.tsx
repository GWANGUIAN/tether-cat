import { CheckIcon, DesktopTowerIcon } from '@phosphor-icons/react';
import type { Tone } from '../../lib/variants.js';
import { Avatar } from '../avatar.js';
import { Badge } from '../badge.js';
import { ListItem } from '../list.js';
import type { PcState } from './pc-switcher.js';

const tones: Record<PcState, Tone> = {
  online: 'success',
  connecting: 'neutral',
  offline: 'neutral',
  attention: 'danger',
};

export interface PcListItemProps {
  name: string;
  state: PcState;
  /** 색을 보지 않아도 알 수 있게 글로 적습니다. 예: "작업 중 2" */
  statusText: string;
  /** 승인이나 답을 기다리는 일입니다. 예: "확인할 일 2" */
  waitingText?: string | undefined;
  /** 지금 쓰는 PC입니다. */
  selected?: boolean;
  /** 누르면 다음 화면으로 넘어갑니다. */
  chevron?: boolean;
  onSelect: () => void;
}

/** 등록한 PC 한 대입니다. PC를 고르거나 관리하는 목록에 놓습니다. */
export function PcListItem({
  name,
  state,
  statusText,
  waitingText,
  selected = false,
  chevron = false,
  onSelect,
}: PcListItemProps) {
  return (
    <ListItem
      title={name}
      selected={selected}
      chevron={chevron}
      onSelect={onSelect}
      leading={
        <Avatar
          alt=""
          tone={state === 'online' ? 'primary' : 'neutral'}
          fallback={<DesktopTowerIcon weight="fill" />}
        />
      }
      description={
        <span className="mt-1 flex flex-wrap gap-1">
          <Badge tone={tones[state]} dot>
            {statusText}
          </Badge>
          {waitingText !== undefined && <Badge tone="accent">{waitingText}</Badge>}
        </span>
      }
      {...(selected && {
        trailing: <CheckIcon weight="bold" aria-hidden className="size-5 text-primary-strong" />,
      })}
    />
  );
}
