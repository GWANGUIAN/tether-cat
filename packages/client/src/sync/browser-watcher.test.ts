import { expect, it, vi } from 'vitest';
import { BrowserWatcher } from './browser-watcher.js';

/** 대기 중인 Promise를 처리합니다. */
const tick = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

function setUp() {
  const told: [string, boolean][] = [];
  const downloads: { blobId: string; finish: (image?: Uint8Array) => void }[] = [];
  const watcher = new BrowserWatcher({
    setWatching: async (roomId, enabled) => void told.push([roomId, enabled]),
    download: (blobId) =>
      new Promise((resolve) => {
        downloads.push({ blobId, finish: resolve });
      }),
  });
  return { watcher, told, downloads };
}

it('처음 볼 때와 마지막으로 닫을 때만 PC에 알린다', () => {
  const { watcher, told, downloads } = setUp();
  const closeFirst = watcher.watch('a', () => {});
  const closeSecond = watcher.watch('a', () => {});
  closeFirst();
  closeFirst();
  expect(told).toEqual([['a', true]]);
  closeSecond();
  expect(told).toEqual([
    ['a', true],
    ['a', false],
  ]);
  watcher.receive('a', 'late');
  watcher.resume();
  expect(downloads).toEqual([]);
  expect(told).toHaveLength(2);
});

it('받는 동안 밀린 화면은 건너뛰고 가장 새로운 것만 받는다', async () => {
  const { watcher, downloads } = setUp();
  const onFrame = vi.fn<(image: Uint8Array) => void>();
  watcher.watch('a', onFrame);
  for (const blobId of ['1', '2', '3']) watcher.receive('a', blobId);
  downloads[0]?.finish(new Uint8Array([1]));
  await tick();
  expect(downloads.map(({ blobId }) => blobId)).toEqual(['1', '3']);
  expect(onFrame).toHaveBeenCalledWith(new Uint8Array([1]));
});

it('다시 연결되면 보고 있던 방을 다시 요청하고, 닫은 뒤 온 그림은 버린다', async () => {
  const { watcher, told, downloads } = setUp();
  const onFrame = vi.fn<(image: Uint8Array) => void>();
  const close = watcher.watch('a', onFrame);
  watcher.resume();
  expect(told).toEqual([
    ['a', true],
    ['a', true],
  ]);
  watcher.receive('a', '1');
  close();
  downloads[0]?.finish(new Uint8Array([1]));
  await tick();
  expect(onFrame).not.toHaveBeenCalled();
});
