import { type PermissionMode, type Snapshot, snapshotSchema } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { createId } from '../bytes.js';
import { snapshotForPeer } from './snapshot-for-peer.js';

const room = (permissionMode: PermissionMode): Snapshot['rooms'][number] => ({
  id: createId(),
  title: '',
  status: 'idle',
  lastSeq: 0,
  updatedAt: 0,
  pinned: false,
  archived: false,
  permissionMode,
  connectorIds: [],
});

const snapshot: Snapshot = snapshotSchema.parse({
  rooms: [room('auto'), room('read_only')],
  workspaces: [{ id: createId(), name: '작업', permissionMode: 'auto' }],
  connectors: [],
  pendingRequests: [],
  templates: [],
  schedules: [],
  pc: { name: 'PC', claude: 'ready', browser: 'ready', autoMode: true },
});

it('이전 버전에는 모르는 권한을 보내지 않는다', () => {
  const sent = snapshotForPeer(snapshot, '7.3');
  expect(JSON.stringify(sent)).not.toContain('"auto"');
  expect(sent.rooms.map(({ permissionMode }) => permissionMode)).toEqual([
    'auto_edit',
    'read_only',
  ]);
  expect(sent.workspaces[0]?.permissionMode).toBe('auto_edit');
  // 저장된 설정은 그대로입니다.
  expect(snapshot.rooms[0]?.permissionMode).toBe('auto');
});

it('같거나 새 버전에는 그대로 보낸다', () => {
  for (const version of ['7.4', '7.10']) expect(snapshotForPeer(snapshot, version)).toBe(snapshot);
});
