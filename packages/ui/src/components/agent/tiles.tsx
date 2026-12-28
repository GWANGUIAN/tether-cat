import {
  DesktopTowerIcon,
  DeviceMobileIcon,
  FolderIcon,
  FolderDashedIcon,
  PlugsIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { Tone } from '../../lib/variants.js';
import { Avatar } from '../avatar.js';
import { Badge } from '../badge.js';
import { ListItem } from '../list.js';

/** `attention`은 다시 로그인하거나 폴더를 다시 찾아야 하는 상태입니다. */
export type TileStatus = 'connected' | 'disconnected' | 'attention';

export interface TileProps {
  name: string;
  status: TileStatus;
  statusLabel: string;
  /** 있으면 항목 전체를 누를 수 있습니다. */
  onSelect?: () => void;
  /** 다시 연결이나 메뉴 버튼입니다. */
  action?: ReactNode;
}

export const tileTones: Record<TileStatus, Tone> = {
  connected: 'success',
  disconnected: 'neutral',
  attention: 'accent',
};

function Tile({
  name,
  status,
  statusLabel,
  onSelect,
  action,
  leading,
  detail,
}: TileProps & { leading: ReactNode; detail: ReactNode }) {
  return (
    <ListItem
      title={name}
      leading={leading}
      description={
        <span className="flex flex-col items-start gap-1">
          {detail !== undefined && <span>{detail}</span>}
          <Badge tone={tileTones[status]} dot>
            {statusLabel}
          </Badge>
        </span>
      }
      {...(onSelect && { onSelect })}
      {...(action !== undefined && { trailing: action })}
    />
  );
}

export interface ConnectorTileProps extends TileProps {
  description?: string;
  /** 앱에 포함된 로고 주소입니다. */
  logo?: string;
}

export function ConnectorTile({ description, logo, ...props }: ConnectorTileProps) {
  return (
    <Tile
      {...props}
      detail={description}
      leading={
        <Avatar
          alt=""
          fallback={<PlugsIcon weight="fill" />}
          {...(logo !== undefined && { src: logo })}
        />
      }
    />
  );
}

export interface WorkspaceTileProps extends TileProps {
  path: string;
}

export function WorkspaceTile({ path, ...props }: WorkspaceTileProps) {
  const isFound = props.status === 'connected';
  return (
    <Tile
      {...props}
      detail={path}
      leading={
        <Avatar
          alt=""
          tone={isFound ? 'primary' : 'neutral'}
          fallback={isFound ? <FolderIcon weight="fill" /> : <FolderDashedIcon weight="bold" />}
        />
      }
    />
  );
}

export interface DeviceTileProps extends TileProps {
  kind: 'pc' | 'phone';
  /** 예: "5분 전 접속" */
  lastSeen?: string;
}

export function DeviceTile({ kind, lastSeen, ...props }: DeviceTileProps) {
  return (
    <Tile
      {...props}
      detail={lastSeen}
      leading={
        <Avatar
          alt=""
          tone={props.status === 'connected' ? 'primary' : 'neutral'}
          fallback={
            kind === 'pc' ? <DesktopTowerIcon weight="fill" /> : <DeviceMobileIcon weight="fill" />
          }
        />
      }
    />
  );
}
