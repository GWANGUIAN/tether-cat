import { expect, it } from 'vitest';
import { FakeClock } from '../testing/fake-clock.js';
import { BrowserWatch, FRAME_INTERVAL_MS } from './browser-watch.js';

function setUp() {
  const clock = new FakeClock();
  const frames: string[] = [];
  const screen = { data: new Uint8Array([1]) as Uint8Array | undefined, captures: 0 };
  const watch = new BrowserWatch({
    clock,
    capture: async () => {
      screen.captures++;
      return screen.data && { runId: 'run', data: screen.data };
    },
    onFrame: (item) => item.kind === 'browser.frame' && frames.push(item.blobId),
    onError: (error) => {
      throw error;
    },
  });
  return { clock, frames, screen, watch };
}

it('보는 동안에만 화면을 찍고 바뀐 화면만 알린다', async () => {
  const { clock, frames, screen, watch } = setUp();
  await clock.advance(FRAME_INTERVAL_MS * 3);
  expect(screen.captures).toBe(0);

  watch.set('room', 'phone', true);
  await clock.advance(FRAME_INTERVAL_MS * 3);
  expect(frames).toHaveLength(1);
  expect(watch.read(frames[0] ?? '', 0, 10)?.data).toEqual(new Uint8Array([1]));

  screen.data = new Uint8Array([2]);
  await clock.advance(FRAME_INTERVAL_MS);
  expect(frames).toHaveLength(2);

  watch.set('room', 'phone', false);
  const { captures } = screen;
  screen.data = new Uint8Array([3]);
  await clock.advance(FRAME_INTERVAL_MS * 5);
  expect(screen.captures).toBe(captures);
  expect(frames).toHaveLength(2);
  expect(watch.read(frames[1] ?? '', 0, 10)).toBeUndefined();
});

it('폰 연결이 끊기면 멈추고 다른 폰이 보고 있으면 계속한다', async () => {
  const { clock, screen, watch } = setUp();
  watch.set('room', 'a', true);
  watch.set('room', 'b', true);
  await clock.advance(0);
  watch.leave('a');
  const before = screen.captures;
  await clock.advance(FRAME_INTERVAL_MS * 2);
  expect(screen.captures).toBeGreaterThan(before);
  watch.leave('b');
  const after = screen.captures;
  await clock.advance(FRAME_INTERVAL_MS * 2);
  expect(screen.captures).toBe(after);
});

it('브라우저를 아직 쓰지 않으면 알리지 않고 기다린다', async () => {
  const { clock, frames, screen, watch } = setUp();
  screen.data = undefined;
  watch.set('room', 'phone', true);
  await clock.advance(FRAME_INTERVAL_MS * 2);
  expect(frames).toEqual([]);
  screen.data = new Uint8Array([1]);
  await clock.advance(FRAME_INTERVAL_MS);
  expect(frames).toHaveLength(1);
});
