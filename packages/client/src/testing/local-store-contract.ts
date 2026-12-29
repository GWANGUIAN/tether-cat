import { createId } from '@tethercat/link';
import type { ReceivedRoomEvent, Snapshot } from '@tethercat/protocol';
import { beforeEach, describe, expect, it } from 'vitest';
import type { LocalStore, RoomRange, StoredMessage } from '../storage/local-store.js';

const eventOf = (roomId: string, seq: number): ReceivedRoomEvent => ({
  type: 'message.assistant',
  roomId,
  seq,
  id: createId(),
  ts: seq,
  markdown: `답변 ${seq}`,
});

const eventsOf = (roomId: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => eventOf(roomId, from + index));

const snapshot: Snapshot = {
  rooms: [],
  workspaces: [],
  connectors: [],
  pendingRequests: [],
  templates: [],
  schedules: [],
  pc: { name: '내 PC', claude: 'ready', browser: 'unavailable' },
};

const messageOf = (text: string, createdAt: number): StoredMessage => ({
  id: createId(),
  roomId: createId(),
  text,
  delivery: 'next',
  createdAt,
});

const fileOf = (blobId: string) => ({ blobId, name: 'a', mime: 'text/plain', size: 2 });
const withFiles = (id: string, blobIds: string[]) => ({
  range: { roomId: id, firstSeq: 1, lastSeq: 1 },
  events: [
    {
      type: 'message.user' as const,
      id: createId(),
      roomId: id,
      seq: 1,
      ts: 1,
      text: '',
      attachments: blobIds.map(fileOf),
      clientMessageId: createId(),
    },
  ],
});

/**
 * 모든 `LocalStore` 구현이 통과해야 하는 규격입니다. `open`은 비어 있는 저장소를 만들고, 돌려준
 * `reopen`은 앱을 다시 켠 것처럼 같은 저장소를 엽니다.
 */
export function describeLocalStore(
  name: string,
  open: () => Promise<{ store: LocalStore; reopen: () => Promise<LocalStore> }>,
): void {
  describe(`${name}: LocalStore 규격`, () => {
    let store: LocalStore;
    let reopen: () => Promise<LocalStore>;
    const roomId = createId();
    const save = (range: Omit<RoomRange, 'roomId'>, events: ReceivedRoomEvent[]) =>
      store.saveCache({ rooms: [{ range: { roomId, ...range }, events }], removedRooms: [] });

    beforeEach(async () => {
      ({ store, reopen } = await open());
    });

    it('처음에는 비어 있습니다', async () => {
      expect(await store.readCache()).toEqual({
        version: undefined,
        snapshot: undefined,
        ranges: [],
      });
      expect(await store.readEvents(roomId, 10, 10)).toEqual([]);
      expect(await store.readOutbox()).toEqual([]);
      expect(await store.readDraft(roomId)).toBeUndefined();
      expect(await store.readViews()).toEqual([]);
      expect(await store.readBlob(createId())).toBeUndefined();
    });

    it('저장한 내용을 다시 켠 뒤에도 돌려줍니다', async () => {
      const events = eventsOf(roomId, 1, 3);
      const message = messageOf('안녕하세요', 1);
      const blobId = createId();
      await store.resetCache('v1');
      await store.saveCache({
        snapshot,
        rooms: [{ range: { roomId, firstSeq: 1, lastSeq: 3 }, events }],
        removedRooms: [],
      });
      await store.saveOutbox(message);
      await store.saveDraft(roomId, '쓰다 만 글');
      await store.saveView({ roomId, readSeq: 1 });
      await store.saveView({ roomId, readSeq: 2, position: { seq: 1, offset: -3.5 } });
      await store.saveBlob(blobId, new Uint8Array([1, 2, 255]), 100);

      const reopened = await reopen();
      expect(await reopened.readCache()).toEqual({
        version: 'v1',
        snapshot,
        ranges: [{ roomId, firstSeq: 1, lastSeq: 3 }],
      });
      expect(await reopened.readEvents(roomId, 4, 10)).toEqual(events);
      expect(await reopened.readOutbox()).toEqual([message]);
      expect(await reopened.readDraft(roomId)).toBe('쓰다 만 글');
      expect(await reopened.readViews()).toEqual([
        { roomId, readSeq: 2, position: { seq: 1, offset: -3.5 } },
      ]);
      expect(await reopened.readBlob(blobId)).toEqual(new Uint8Array([1, 2, 255]));
    });

    it('기준보다 앞의 이벤트를 가까운 것부터 골라 순번대로 돌려줍니다', async () => {
      const events = eventsOf(roomId, 1, 12);
      const otherRoom = createId();
      await store.saveCache({
        rooms: [
          { range: { roomId, firstSeq: 1, lastSeq: 12 }, events: events.toReversed() },
          {
            range: { roomId: otherRoom, firstSeq: 1, lastSeq: 2 },
            events: eventsOf(otherRoom, 1, 2),
          },
        ],
        removedRooms: [],
      });
      expect(await store.readEvents(roomId, 11, 3)).toEqual(events.slice(7, 10));
      expect(await store.readEvents(roomId, 3, 10)).toEqual(events.slice(0, 2));
    });

    it('범위를 벗어난 이벤트를 지웁니다', async () => {
      const events = eventsOf(roomId, 1, 6);
      await save({ firstSeq: 1, lastSeq: 5 }, events.slice(0, 5));
      await save({ firstSeq: 4, lastSeq: 6 }, events.slice(5));
      expect(await store.readEvents(roomId, 100, 100)).toEqual(events.slice(3));
      await save({ firstSeq: 3, lastSeq: 2 }, []);
      expect(await store.readEvents(roomId, 100, 100)).toEqual([]);
      const { ranges } = await store.readCache();
      expect(ranges).toEqual([{ roomId, firstSeq: 3, lastSeq: 2 }]);
    });

    it('없어진 방의 이벤트, 순번, 읽은 위치를 지웁니다', async () => {
      await save({ firstSeq: 1, lastSeq: 2 }, eventsOf(roomId, 1, 2));
      await store.saveView({ roomId, readSeq: 2 });
      await store.saveCache({ rooms: [], removedRooms: [roomId] });
      expect(await store.readViews()).toEqual([]);
      expect((await store.readCache()).ranges).toEqual([]);
      expect(await store.readEvents(roomId, 100, 100)).toEqual([]);
    });

    it('방이 없어지면 남은 대화에 없는 파일도 지웁니다', async () => {
      const other = createId();
      const [own, shared] = [createId(), createId()];
      await store.saveCache({
        rooms: [withFiles(roomId, [own, shared]), withFiles(other, [shared])],
        removedRooms: [],
      });
      for (const blobId of [own, shared]) await store.saveBlob(blobId, new Uint8Array(3), 100);
      await store.saveCache({ rooms: [], removedRooms: [roomId] });
      expect(await store.readBlob(own)).toBeUndefined();
      // 나눈 방이 함께 쓰는 파일입니다.
      expect(await store.readBlob(shared)).toHaveLength(3);
    });

    it('캐시를 비워도 미전송함, 작성 중인 글, 읽은 위치는 남깁니다', async () => {
      const message = messageOf('보내지 못한 글', 1);
      const blobId = createId();
      await store.saveCache({
        snapshot,
        rooms: [{ range: { roomId, firstSeq: 1, lastSeq: 1 }, events: [eventOf(roomId, 1)] }],
        removedRooms: [],
      });
      await store.saveBlob(blobId, new Uint8Array(3), 100);
      await store.saveOutbox(message);
      await store.saveDraft(roomId, '쓰다 만 글');
      await store.saveView({ roomId, readSeq: 1 });
      await store.resetCache('v2');
      expect(await store.readViews()).toEqual([{ roomId, readSeq: 1 }]);
      expect(await store.readCache()).toEqual({ version: 'v2', snapshot: undefined, ranges: [] });
      expect(await store.readEvents(roomId, 100, 100)).toEqual([]);
      expect(await store.readBlob(blobId)).toBeUndefined();
      expect(await store.readOutbox()).toEqual([message]);
      expect(await store.readDraft(roomId)).toBe('쓰다 만 글');
    });

    it('미전송함은 저장한 순서를 지킵니다', async () => {
      // 폰의 시계가 뒤로 가도 순서가 바뀌지 않아야 합니다.
      const messages = [messageOf('하나', 30), messageOf('둘', 20), messageOf('셋', 10)];
      for (const message of messages) await store.saveOutbox(message);
      expect(await store.readOutbox()).toEqual(messages);
      await store.deleteOutbox(messages[1]?.id ?? '');
      expect(await store.readOutbox()).toEqual([messages[0], messages[2]]);
      const again: StoredMessage = {
        ...messageOf('하나', 40),
        id: messages[0]?.id ?? '',
        newRoom: { permissionMode: 'ask', connectorIds: [] },
      };
      await store.saveOutbox(again);
      expect(await store.readOutbox()).toEqual([messages[2], again]);
    });

    it('첨부 파일은 메시지를 지울 때까지 보관합니다', async () => {
      const [shared, own] = [createId(), createId()];
      const first = { ...messageOf('하나', 1), attachments: [fileOf(shared), fileOf(own)] };
      const second = { ...messageOf('둘', 2), attachments: [fileOf(shared)] };
      const bytes = new Uint8Array([1, 2]);
      await store.saveOutbox(first, [
        { blobId: shared, bytes },
        { blobId: own, bytes },
      ]);
      await store.saveOutbox(second);
      await store.resetCache('v2');
      const reopened = await reopen();
      expect(await reopened.readOutbox()).toEqual([first, second]);
      expect(await reopened.readUpload(own)).toEqual(bytes);
      await reopened.deleteOutbox(first.id);
      expect(await reopened.readUpload(own)).toBeUndefined();
      // 다시 보내려고 같은 파일을 쓰는 메시지가 남아 있습니다.
      expect(await reopened.readUpload(shared)).toEqual(bytes);
      await reopened.deleteOutbox(second.id);
      expect(await reopened.readUpload(shared)).toBeUndefined();
    });

    it('빈 글을 저장하면 작성 중인 글을 지웁니다', async () => {
      await store.saveDraft(roomId, '글');
      await store.saveDraft(roomId, '');
      expect(await store.readDraft(roomId)).toBeUndefined();
    });

    it('파일이 한도를 넘으면 오래전에 읽은 것부터 지웁니다', async () => {
      const [a, b, c] = [createId(), createId(), createId()];
      await store.saveBlob(a, new Uint8Array(40), 100);
      await store.saveBlob(b, new Uint8Array(40), 100);
      await store.readBlob(a);
      await store.saveBlob(c, new Uint8Array(40), 100);
      expect(await store.readBlob(b)).toBeUndefined();
      expect(await store.readBlob(a)).toHaveLength(40);
      expect(await store.readBlob(c)).toHaveLength(40);
    });

    it('모두 지우면 아무것도 남지 않습니다', async () => {
      const blobId = createId();
      await store.resetCache('v1');
      await store.saveCache({
        snapshot,
        rooms: [{ range: { roomId, firstSeq: 1, lastSeq: 1 }, events: [eventOf(roomId, 1)] }],
        removedRooms: [],
      });
      await store.saveOutbox(messageOf('글', 1));
      await store.saveDraft(roomId, '글');
      await store.saveView({ roomId, readSeq: 1 });
      await store.saveBlob(blobId, new Uint8Array(3), 100);
      await store.deleteAll();
      const reopened = await reopen();
      expect(await reopened.readCache()).toEqual({
        version: undefined,
        snapshot: undefined,
        ranges: [],
      });
      expect(await reopened.readEvents(roomId, 100, 100)).toEqual([]);
      expect(await reopened.readOutbox()).toEqual([]);
      expect(await reopened.readDraft(roomId)).toBeUndefined();
      expect(await reopened.readViews()).toEqual([]);
      expect(await reopened.readBlob(blobId)).toBeUndefined();
    });
  });
}
