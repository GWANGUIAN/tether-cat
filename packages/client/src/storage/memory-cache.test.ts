import { expect, it } from 'vitest';
import { createMemoryLocalStore } from '../testing/index.js';
import { withMemoryCache } from './memory-cache.js';

const roomId = '00000000-0000-4000-8000-000000000001';

it('대화는 디스크에 남기지 않고, 보내지 않은 것과 읽은 위치는 남깁니다', async () => {
  const disk = createMemoryLocalStore();
  const store = withMemoryCache(disk);
  const event = {
    type: 'message.assistant',
    roomId,
    seq: 1,
    id: roomId,
    ts: 0,
    markdown: '답',
  } as const;
  await store.resetCache('1');
  await store.saveCache({
    rooms: [{ range: { roomId, firstSeq: 1, lastSeq: 1 }, events: [event] }],
    removedRooms: [],
  });
  await store.saveBlob('파일', new Uint8Array([1]), 100);
  await store.saveView({ roomId, readSeq: 1 });
  await store.saveDraft(roomId, '쓰던 글');

  expect(await store.readEvents(roomId, 2, 10)).toEqual([event]);
  expect(await disk.readCache()).toEqual({ version: undefined, snapshot: undefined, ranges: [] });
  expect(await disk.readBlob('파일')).toBeUndefined();

  const reopened = withMemoryCache(disk);
  expect(await reopened.readEvents(roomId, 2, 10)).toEqual([]);
  expect(await reopened.readDraft(roomId)).toBe('쓰던 글');
  expect(await reopened.readViews()).toEqual([{ roomId, readSeq: 1 }]);

  await reopened.saveCache({ rooms: [], removedRooms: [roomId] });
  expect(await disk.readViews()).toEqual([]);
});
