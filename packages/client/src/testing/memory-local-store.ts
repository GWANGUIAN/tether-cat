import { findBlobIds } from '../storage/blob-ids.js';
import type { LocalStore, StoredMessage, StoredView } from '../storage/local-store.js';
import { createMemoryCache, type MemoryCacheData } from '../storage/memory-cache.js';

/** 브라우저와 Node에 모두 있지만, 이 패키지는 어느 쪽의 타입도 쓰지 않습니다. */
declare function structuredClone<T>(value: T): T;

export interface MemoryLocalStore extends LocalStore {
  /** 저장된 값을 직접 바꿔 손상을 흉내 냅니다. */
  readonly data: MemoryCacheData;
  /** `saveCache`가 저장하기 전에 부릅니다. 던지면 저장하지 않습니다. */
  beforeSave: () => Promise<void>;
}

/** 메모리에 저장합니다. 넣고 꺼낸 값을 바꿔도 저장된 값은 바뀌지 않습니다. */
export function createMemoryLocalStore(): MemoryLocalStore {
  const cache = createMemoryCache();
  const { data } = cache;
  const outbox = new Map<string, StoredMessage>();
  const drafts = new Map<string, string>();
  const views = new Map<string, StoredView>();
  const blobs = new Map<string, Uint8Array>();
  const uploads = new Map<string, Uint8Array>();

  const store: MemoryLocalStore = {
    data,
    beforeSave: async () => {},
    readCache: cache.readCache,
    saveCache: async (changes) => {
      const copy = structuredClone(changes);
      await store.beforeSave();
      await cache.saveCache(copy);
      const { removedRooms } = copy;
      for (const roomId of removedRooms) views.delete(roomId);
      if (removedRooms.length === 0) return;
      const used = findBlobIds([...data.events.values()].map((events) => [...events.values()]));
      for (const blobId of blobs.keys()) if (!used.has(blobId)) blobs.delete(blobId);
    },
    readEvents: cache.readEvents,
    resetCache: async (version) => {
      await cache.resetCache(version);
      blobs.clear();
    },
    readOutbox: async () => structuredClone([...outbox.values()]),
    saveOutbox: async (message, files = []) => {
      outbox.delete(message.id);
      outbox.set(message.id, structuredClone(message));
      for (const { blobId, bytes } of files) uploads.set(blobId, bytes.slice());
    },
    deleteOutbox: async (id) => {
      outbox.delete(id);
      const used = new Set(
        [...outbox.values()].flatMap(({ attachments = [] }) => attachments.map((f) => f.blobId)),
      );
      for (const blobId of uploads.keys()) if (!used.has(blobId)) uploads.delete(blobId);
    },
    readUpload: async (blobId) => uploads.get(blobId)?.slice(),
    readViews: async () => structuredClone([...views.values()]),
    saveView: async (view) => void views.set(view.roomId, structuredClone(view)),
    readDraft: async (roomId) => drafts.get(roomId),
    saveDraft: async (roomId, text) => {
      if (text === '') drafts.delete(roomId);
      else drafts.set(roomId, text);
    },
    readBlob: async (blobId) => {
      const bytes = blobs.get(blobId);
      if (!bytes) return undefined;
      // 마지막에 읽은 것이 뒤로 가게 다시 넣습니다.
      blobs.delete(blobId);
      blobs.set(blobId, bytes);
      return bytes.slice();
    },
    saveBlob: async (blobId, bytes, maxTotalBytes) => {
      blobs.delete(blobId);
      blobs.set(blobId, bytes.slice());
      let total = [...blobs.values()].reduce((sum, blob) => sum + blob.length, 0);
      for (const [id, blob] of blobs) {
        if (total <= maxTotalBytes) break;
        blobs.delete(id);
        total -= blob.length;
      }
    },
    deleteAll: async () => {
      cache.clear();
      outbox.clear();
      uploads.clear();
      drafts.clear();
      views.clear();
      blobs.clear();
    },
  };
  return store;
}
