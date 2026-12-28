import { expect, it, vi } from 'vitest';
import { createMemoryLocalStore } from '../testing/index.js';
import { BlobCache } from './blob-cache.js';

const data = new Uint8Array(3).fill(7);
/** `data`의 SHA-256입니다. */
const sha256 = '6a7dc6f4267242f01f6636a45c31da51c036da1e9879abce7e1d0aaa76aad876';

/** 한 바이트씩 보내고, `next`를 부를 때까지 붙잡아 둡니다. */
function setUp() {
  const requested: number[] = [];
  /** 붙잡아 둔 조각입니다. */
  const held: (() => void)[] = [];
  const cache = new BlobCache(createMemoryLocalStore(), () => ({
    readBlobChunk: async (blobId, offset) => {
      requested.push(offset);
      await new Promise<void>((resolve) => held.push(resolve));
      return {
        type: 'blob.chunk',
        requestId: 'r',
        blobId,
        offset,
        totalSize: 3,
        sha256,
        data: data.slice(offset, offset + 1),
      };
    },
  }));
  const next = async () => {
    await vi.waitUntil(() => held.length > 0);
    held.shift()?.();
  };
  return { cache, requested, next };
}

it('한쪽이 취소해도 기다리는 쪽이 있으면 이어서 한 번만 받습니다', async () => {
  const { cache, requested, next } = setUp();
  let isClosed = false;
  const closed = cache.get('a', { isCancelled: () => isClosed });
  await next();
  await vi.waitUntil(() => requested.length === 2);
  isClosed = true;
  const progress: number[] = [];
  const opened = cache.get('a', { onProgress: (bytes) => progress.push(bytes) });
  await next();
  await next();
  expect(await opened).toEqual(data);
  expect(await closed).toBeUndefined();
  expect(requested).toEqual([0, 1, 2]);
  expect(progress).toEqual([2, 3]);
  // 받은 파일은 다시 요청하지 않습니다.
  expect(await cache.get('a')).toEqual(data);
  expect(requested).toHaveLength(3);
});

it('모두 취소하면 그만 받고, 다시 열면 새로 받습니다', async () => {
  const { cache, requested, next } = setUp();
  let isClosed = false;
  const closed = cache.get('a', { isCancelled: () => isClosed });
  await vi.waitUntil(() => requested.length === 1);
  isClosed = true;
  await next();
  expect(await closed).toBeUndefined();
  const count = requested.length;
  const opened = cache.get('a');
  await next();
  await next();
  await next();
  expect(await opened).toEqual(data);
  expect(requested.length - count).toBe(3);
});
