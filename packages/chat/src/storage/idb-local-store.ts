import {
  findBlobIds,
  type LocalStore,
  type RoomRange,
  type StoredMessage,
  type StoredView,
} from '@tethercat/client';
import { type DBSchema, deleteDB, type IDBPDatabase, openDB } from 'idb';

/** 저장 내용은 `SyncClient`가 읽을 때 확인하므로 `unknown`으로 둡니다. */
interface Schema extends DBSchema {
  /** `version`과 `snapshot` */
  meta: { key: string; value: unknown };
  ranges: { key: string; value: RoomRange };
  events: { key: [roomId: string, seq: number]; value: unknown };
  /** 키는 저장한 순서대로 늘어나는 번호입니다. */
  outbox: { key: number; value: StoredMessage; indexes: { id: string } };
  /** 아직 PC가 받지 않은 첨부 파일입니다. */
  uploads: { key: string; value: Uint8Array };
  drafts: { key: string; value: string };
  views: { key: string; value: StoredView };
  blobs: { key: string; value: Uint8Array };
  /** 파일을 읽지 않고도 크기를 더할 수 있게 따로 둡니다. */
  blobInfo: { key: string; value: { size: number; usedAt: number } };
}

/** 캐시를 비울 때 함께 지우는 것과 남기는 것입니다. */
const cacheStores = ['meta', 'ranges', 'events', 'blobs', 'blobInfo'] as const;
const keptStores = ['outbox', 'uploads', 'drafts', 'views'] as const;

/** 저장소의 구조를 바꿀 때 올립니다. 저장한 내용의 형식 버전은 `client`가 따로 관리합니다. */
const DB_VERSION = 3;

/** 화면의 IndexedDB에 저장합니다. 고른 이유는 docs/adr/0007-mobile-app.md에 있습니다. */
export async function openIdbLocalStore(name: string): Promise<LocalStore> {
  const db = await openDB<Schema>(name, DB_VERSION, {
    upgrade: (upgraded, oldVersion) => {
      if (oldVersion < 1) {
        for (const store of ['meta', 'ranges', 'events', 'drafts', 'blobs', 'blobInfo'] as const) {
          upgraded.createObjectStore(store);
        }
        upgraded.createObjectStore('outbox', { autoIncrement: true }).createIndex('id', 'id');
      }
      if (oldVersion < 2) upgraded.createObjectStore('views', { keyPath: 'roomId' });
      if (oldVersion < 3) upgraded.createObjectStore('uploads');
    },
    // 닫지 않으면 `deleteIdbLocalStore`가 끝나지 않습니다.
    blocking: () => db.close(),
  });
  return createStore(db);
}

/** 저장소를 통째로 지웁니다. 열어 둔 저장소는 더 쓸 수 없습니다. */
export async function deleteIdbLocalStore(name: string): Promise<void> {
  await deleteDB(name);
}

/** 이 기기에 있는 모든 IndexedDB의 이름입니다. 다른 용도로 쓰는 것도 들어 있습니다. */
export async function listIdbNames(): Promise<string[]> {
  return (await indexedDB.databases()).flatMap(({ name }) => name ?? []);
}

function createStore(db: IDBPDatabase<Schema>): LocalStore {
  let lastUsedAt = 0;
  /** 같은 밀리초에 쓴 파일도 순서를 가릴 수 있게 항상 앞보다 큰 값을 줍니다. */
  const nextUsedAt = () => (lastUsedAt = Math.max(Date.now(), lastUsedAt + 1));

  return {
    readCache: async () => {
      const tx = db.transaction(['meta', 'ranges']);
      const [version, snapshot, ranges] = await Promise.all([
        tx.objectStore('meta').get('version'),
        tx.objectStore('meta').get('snapshot'),
        tx.objectStore('ranges').getAll(),
        tx.done,
      ]);
      return { version, snapshot, ranges };
    },
    saveCache: async ({ snapshot, rooms, removedRooms }) => {
      const stores = ['meta', 'ranges', 'events', 'views', 'blobs', 'blobInfo'] as const;
      const tx = db.transaction(stores, 'readwrite');
      const [meta, ranges, events, views, blobs, blobInfo] = [
        tx.objectStore('meta'),
        tx.objectStore('ranges'),
        tx.objectStore('events'),
        tx.objectStore('views'),
        tx.objectStore('blobs'),
        tx.objectStore('blobInfo'),
      ];
      const deleteUnusedBlobs = async () => {
        const ids = await blobInfo.getAllKeys();
        if (ids.length === 0) return;
        // 위에서 부탁한 변경이 모두 반영된 뒤에 읽습니다.
        const used = findBlobIds(await events.getAll());
        await Promise.all(
          ids
            .filter((id) => !used.has(id))
            .flatMap((id) => [blobs.delete(id), blobInfo.delete(id)]),
        );
      };
      await Promise.all([
        snapshot && meta.put(snapshot, 'snapshot'),
        ...removedRooms.flatMap((roomId) => [
          ranges.delete(roomId),
          events.delete(allOf(roomId)),
          views.delete(roomId),
        ]),
        ...rooms.flatMap(({ range, events: added }) => {
          const { roomId, firstSeq, lastSeq } = range;
          return [
            ...added.map((event) => events.put(event, [roomId, event.seq])),
            events.delete(IDBKeyRange.bound([roomId], [roomId, firstSeq], false, true)),
            events.delete(IDBKeyRange.bound([roomId, lastSeq], [roomId, []], true, false)),
            ranges.put(range, roomId),
          ];
        }),
        removedRooms.length > 0 && deleteUnusedBlobs(),
        tx.done,
      ]);
    },
    readEvents: (roomId, beforeSeq, limit) =>
      // 순번에는 빈 번호가 없으므로 개수로 시작 위치를 정합니다. 있으면 읽은 쪽이 알아냅니다.
      db.getAll(
        'events',
        IDBKeyRange.bound([roomId, beforeSeq - limit], [roomId, beforeSeq], false, true),
      ),
    resetCache: async (version) => {
      const tx = db.transaction(cacheStores, 'readwrite');
      await Promise.all([
        ...cacheStores.map((store) => tx.objectStore(store).clear()),
        tx.objectStore('meta').put(version, 'version'),
        tx.done,
      ]);
    },

    readOutbox: () => db.getAll('outbox'),
    saveOutbox: async (message, files = []) => {
      const tx = db.transaction(['outbox', 'uploads'], 'readwrite');
      const [outbox, uploads] = [tx.objectStore('outbox'), tx.objectStore('uploads')];
      const key = await outbox.index('id').getKey(message.id);
      if (key !== undefined) await outbox.delete(key);
      await Promise.all([
        outbox.add(message),
        ...files.map(({ blobId, bytes }) => uploads.put(bytes, blobId)),
        tx.done,
      ]);
    },
    deleteOutbox: async (id) => {
      const tx = db.transaction(['outbox', 'uploads'], 'readwrite');
      const [outbox, uploads] = [tx.objectStore('outbox'), tx.objectStore('uploads')];
      const key = await outbox.index('id').getKey(id);
      if (key !== undefined) await outbox.delete(key);
      const [others, saved] = await Promise.all([outbox.getAll(), uploads.getAllKeys()]);
      const used = new Set(
        others.flatMap(({ attachments = [] }) => attachments.map(({ blobId }) => blobId)),
      );
      await Promise.all([
        ...saved.filter((blobId) => !used.has(blobId)).map((blobId) => uploads.delete(blobId)),
        tx.done,
      ]);
    },
    readUpload: (blobId) => db.get('uploads', blobId),

    readViews: () => db.getAll('views'),
    saveView: async (view) => {
      await db.put('views', view);
    },

    readDraft: (roomId) => db.get('drafts', roomId),
    saveDraft: async (roomId, text) => {
      if (text === '') await db.delete('drafts', roomId);
      else await db.put('drafts', text, roomId);
    },

    readBlob: async (blobId) => {
      const tx = db.transaction(['blobs', 'blobInfo'], 'readwrite');
      const bytes = await tx.objectStore('blobs').get(blobId);
      if (bytes) {
        await tx.objectStore('blobInfo').put({ size: bytes.length, usedAt: nextUsedAt() }, blobId);
      }
      await tx.done;
      return bytes;
    },
    saveBlob: async (blobId, bytes, maxTotalBytes) => {
      const tx = db.transaction(['blobs', 'blobInfo'], 'readwrite');
      const [blobs, info] = [tx.objectStore('blobs'), tx.objectStore('blobInfo')];
      const [ids, infos] = await Promise.all([info.getAllKeys(), info.getAll()]);
      const others = ids
        .flatMap((id, index) => {
          const saved = infos[index];
          return saved && id !== blobId ? [{ id, ...saved }] : [];
        })
        .toSorted((a, b) => a.usedAt - b.usedAt);
      let total = bytes.length + others.reduce((sum, { size }) => sum + size, 0);
      const removed: string[] = [];
      for (const { id, size } of others) {
        if (total <= maxTotalBytes) break;
        removed.push(id);
        total -= size;
      }
      await Promise.all([
        ...removed.flatMap((id) => [blobs.delete(id), info.delete(id)]),
        blobs.put(bytes, blobId),
        info.put({ size: bytes.length, usedAt: nextUsedAt() }, blobId),
        tx.done,
      ]);
    },

    deleteAll: async () => {
      const stores = [...cacheStores, ...keptStores];
      const tx = db.transaction(stores, 'readwrite');
      await Promise.all([...stores.map((store) => tx.objectStore(store).clear()), tx.done]);
    },
  };
}

/** 방 하나의 모든 이벤트입니다. 키를 비교할 때 배열은 어떤 숫자보다도 뒤입니다. */
const allOf = (roomId: string) => IDBKeyRange.bound([roomId], [roomId, []]);
