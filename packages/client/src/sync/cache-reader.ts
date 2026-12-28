import {
  PROTOCOL_VERSION,
  type ReceivedRoomEvent,
  receivedRoomEventSchema,
  type Snapshot,
  snapshotSchema,
} from '@tethercat/protocol';
import { z } from 'zod';
import type { LocalStore, RoomRange } from '../storage/local-store.js';

/**
 * 저장 형식을 바꾸면 앞의 숫자를 올립니다. 규격 버전도 넣어, 예전에 모르던 이벤트를 앱을
 * 업데이트한 뒤 제대로 다시 받게 합니다.
 */
export const CACHE_VERSION = `1/${PROTOCOL_VERSION}`;

const rangeSchema = z
  .object({ roomId: z.uuid(), firstSeq: z.int().min(1), lastSeq: z.int().min(0) })
  .refine(({ firstSeq, lastSeq }) => firstSeq <= lastSeq + 1);

/** 캐시가 손상됐습니다. 캐시만 비우고 다시 받아야 합니다. */
export class DamagedCacheError extends Error {
  override readonly name = 'DamagedCacheError';
}

export interface Cache {
  snapshot: Snapshot | undefined;
  ranges: RoomRange[];
}

/**
 * 저장된 내용을 읽습니다. 처음 연결해 아무것도 저장하지 않았으면 `undefined`이고, 형식이 다르면
 * `DamagedCacheError`입니다.
 */
export async function readCache(store: LocalStore): Promise<Cache | undefined> {
  const { version, snapshot, ranges } = await store.readCache();
  if (version === undefined && snapshot === undefined && ranges.length === 0) return undefined;
  if (version !== CACHE_VERSION) throw new DamagedCacheError();
  const parsed = z
    .object({ snapshot: snapshotSchema.optional(), ranges: z.array(rangeSchema) })
    .safeParse({ snapshot, ranges });
  if (!parsed.success) throw new DamagedCacheError();
  return { snapshot: parsed.data.snapshot, ranges: parsed.data.ranges };
}

/** `range` 안에서 `beforeSeq` 앞의 이벤트를 읽습니다. 빠진 것이 있으면 `DamagedCacheError`입니다. */
export async function readCachedEvents(
  store: LocalStore,
  range: RoomRange,
  beforeSeq: number,
  limit: number,
): Promise<ReceivedRoomEvent[]> {
  const count = Math.min(limit, beforeSeq - range.firstSeq);
  if (count <= 0) return [];
  const events = z
    .array(receivedRoomEventSchema)
    .safeParse(await store.readEvents(range.roomId, beforeSeq, count));
  if (!events.success || !isContinuous(events.data, beforeSeq) || events.data.length !== count) {
    throw new DamagedCacheError();
  }
  return events.data;
}

/** `beforeSeq` 바로 앞까지 빈 번호 없이 이어지는지 확인합니다. */
export function isContinuous(events: readonly ReceivedRoomEvent[], beforeSeq: number): boolean {
  const firstSeq = beforeSeq - events.length;
  return events.every(({ seq }, index) => seq === firstSeq + index);
}
