import {
  isAtLeastVersion,
  type PermissionMode,
  type ProtocolVersion,
  type Snapshot,
} from '@tethercat/protocol';

/** 권한 `auto`를 처음 안 버전입니다. */
const AUTO_MODE_VERSION = '7.4';

/**
 * 받는 쪽의 버전이 읽을 수 있는 상태로 바꿉니다. 모르는 권한이 하나라도 있으면 이전 폰은 상태 전체를
 * 읽지 못하므로, 그 폰에는 `auto`를 가장 가까운 `auto_edit`으로 보여 줍니다. PC의 설정은 바뀌지 않습니다.
 */
export function snapshotForPeer(snapshot: Snapshot, version: ProtocolVersion): Snapshot {
  if (isAtLeastVersion(version, AUTO_MODE_VERSION)) return snapshot;
  return {
    ...snapshot,
    rooms: snapshot.rooms.map(withKnownMode),
    workspaces: snapshot.workspaces.map(withKnownMode),
    schedules: snapshot.schedules.map(withKnownMode),
  };
}

const withKnownMode = <T extends { permissionMode: PermissionMode }>(item: T): T =>
  item.permissionMode === 'auto' ? { ...item, permissionMode: 'auto_edit' } : item;
