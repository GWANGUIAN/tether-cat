import type { CacheChanges, LocalStore, RoomRange } from './local-store.js';

/** 브라우저와 Node에 모두 있지만, 이 패키지는 어느 쪽의 타입도 쓰지 않습니다. */
declare function structuredClone<T>(value: T): T;

export interface MemoryCacheData {
  version: unknown;
  snapshot: unknown;
  ranges: Map<string, RoomRange>;
  events: Map<string, Map<number, unknown>>;
}

const emptyData = (): MemoryCacheData => ({
  version: undefined,
  snapshot: undefined,
  ranges: new Map(),
  events: new Map(),
});

/** 대화의 캐시만 메모리에 둡니다. 넣고 꺼낸 값을 바꿔도 저장된 값은 바뀌지 않습니다. */
export function createMemoryCache() {
  const data = emptyData();
  return {
    data,
    clear: () => void Object.assign(data, emptyData()),
    readCache: async () => ({
      version: data.version,
      snapshot: structuredClone(data.snapshot),
      ranges: structuredClone([...data.ranges.values()]),
    }),
    saveCache: async (changes: CacheChanges): Promise<void> => {
      const { snapshot, rooms, removedRooms } = structuredClone(changes);
      if (snapshot) data.snapshot = snapshot;
      for (const roomId of removedRooms) {
        data.ranges.delete(roomId);
        data.events.delete(roomId);
      }
      for (const { range, events } of rooms) {
        const saved = data.events.get(range.roomId) ?? new Map<number, unknown>();
        for (const event of events) saved.set(event.seq, event);
        for (const seq of saved.keys()) {
          if (seq < range.firstSeq || seq > range.lastSeq) saved.delete(seq);
        }
        data.events.set(range.roomId, saved);
        data.ranges.set(range.roomId, range);
      }
    },
    readEvents: async (roomId: string, beforeSeq: number, limit: number): Promise<unknown[]> =>
      structuredClone(
        [...(data.events.get(roomId) ?? [])]
          .filter(([seq]) => seq < beforeSeq)
          .toSorted(([a], [b]) => a - b)
          .slice(-limit)
          .map(([, event]) => event),
      ),
    resetCache: async (version: string): Promise<void> => {
      Object.assign(data, emptyData(), { version });
    },
  };
}

/**
 * 원본이 같은 PC에 있는 화면의 저장소입니다. 대화와 파일은 다시 읽으면 되므로 디스크에 또 남기지 않고, 아직
 * 보내지 않은 것과 읽은 위치만 `store`에 보관합니다.
 */
export function withMemoryCache(store: LocalStore): LocalStore {
  const cache = createMemoryCache();
  return {
    ...store,
    readCache: cache.readCache,
    readEvents: cache.readEvents,
    resetCache: cache.resetCache,
    saveCache: async (changes) => {
      await cache.saveCache(changes);
      const { removedRooms } = changes;
      if (removedRooms.length > 0) await store.saveCache({ rooms: [], removedRooms });
    },
    readBlob: async () => undefined,
    saveBlob: async () => {},
    deleteAll: async () => {
      cache.clear();
      await store.deleteAll();
    },
  };
}
