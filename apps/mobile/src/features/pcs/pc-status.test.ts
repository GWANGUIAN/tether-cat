import type { ClientState } from '@tethercat/client';
import { createAppError } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { summarizePc } from './pc-status.js';

const online: ClientState = {
  loaded: true,
  synced: true,
  pcOnline: true,
  connection: { status: 'online' },
  snapshot: undefined,
};

it.each<[string, Partial<ClientState>, boolean, string, string]>([
  ['이어짐', {}, true, 'online', '연결됨'],
  ['PC만 꺼짐', { pcOnline: false }, true, 'offline', '꺼져 있거나 인터넷이 끊김'],
  [
    '연결 중',
    { synced: false, pcOnline: undefined, connection: { status: 'connecting' } },
    true,
    'connecting',
    '연결하는 중',
  ],
  [
    '폰의 인터넷이 끊김',
    { synced: false, pcOnline: undefined, connection: { status: 'connecting' } },
    false,
    'offline',
    '인터넷에 연결되지 않음',
  ],
  [
    '버전이 다름',
    {
      synced: false,
      connection: { status: 'failed', error: createAppError('VERSION_MISMATCH', '업데이트') },
    },
    true,
    'attention',
    '업데이트 필요',
  ],
])('%s', (_, changes, phoneOnline, state, text) => {
  expect(summarizePc({ ...online, ...changes }, phoneOnline)).toMatchObject({ state, text });
});
