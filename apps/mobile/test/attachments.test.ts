import { MAX_ATTACHMENTS } from '@tethercat/protocol';
import { expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { input, openRoom } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

async function openChat() {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '여행', count: 2 });
  pc.addRoom({ title: '회의록', count: 2 });
  const app = await openSyncedApp(pc);
  await openRoom('여행');
  return { ...app, roomId };
}

const button = (name: string | RegExp) => page.getByRole('button', { name });
const send = () => button('보내기').click();
const text = (name: string, content = '내용') => new File([content], name, { type: 'text/plain' });

/** 시험에서는 폰의 선택 창이 열리지 않으므로 고른 결과만 넣습니다. */
async function pick(source: string, files: File[]) {
  const open = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
  await button('파일 첨부').click();
  await button(source).click();
  open.mockRestore();
  const element = document.querySelector<HTMLInputElement>('input[type=file]');
  if (!element) throw new Error('파일을 고르는 창을 열지 않았습니다.');
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  element.files = transfer.files;
  element.dispatchEvent(new Event('change'));
  return element;
}

/** 촬영 위치가 든 사진입니다. */
async function photoWithLocation(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d')?.fillRect(0, 0, width, height);
  const jpeg = new Uint8Array(
    await (await canvas.convertToBlob({ type: 'image/jpeg' })).arrayBuffer(),
  );
  const exif = new TextEncoder().encode('Exif\0\0GPS 37.5665,126.9780');
  const segment = new Uint8Array([0xff, 0xe1, 0, exif.length + 2, ...exif]);
  return new File([jpeg.slice(0, 2), segment, jpeg.slice(2)], 'IMG_1.jpeg', {
    type: 'image/jpeg',
  });
}

it('사진은 줄이고 촬영 위치를 지워서 보냅니다', async () => {
  const { pc } = await openChat();
  const source = await photoWithLocation(4000, 1000);
  expect(await source.text()).toContain('GPS');
  const element = await pick('사진 찍기', [source]);
  expect(element).toMatchObject({ accept: 'image/*', multiple: false });
  await expect.element(button('IMG_1.jpg 첨부 취소')).toBeVisible();
  // 고르기만 해서는 보내지 않습니다.
  expect(pc.sent()).toEqual([]);
  expect(pc.files.size).toBe(0);
  await userEvent.fill(input(), '어디야?');
  await send();
  await expect.element(button('IMG_1.jpg 보기')).toBeVisible();
  await expect.poll(() => pc.sent()).toEqual(['어디야?']);
  const [data] = pc.files.values();
  const sent = new Blob([new Uint8Array(data ?? [])]);
  expect(await sent.text()).not.toContain('GPS');
  expect(await createImageBitmap(sent)).toMatchObject({ width: 2000, height: 500 });
});

it('글 없이 파일만 보내고, 보낸 파일을 열어 볼 수 있습니다', async () => {
  const { pc } = await openChat();
  await pick('파일 고르기', [text('메모.txt', '숙소는 바다 앞')]);
  await send();
  await expect.poll(() => pc.sent()).toEqual(['']);
  await button(/메모\.txt/).click();
  await expect.element(page.getByText('숙소는 바다 앞')).toBeVisible();
});

it('첨부를 빼거나, 다른 방을 보고 와도 남아 있습니다', async () => {
  await openChat();
  await pick('파일 고르기', [text('a.txt'), text('b.txt')]);
  await button('a.txt 첨부 취소').click();
  await button('뒤로').click();
  await openRoom('회의록');
  await expect.element(button('b.txt 첨부 취소')).not.toBeInTheDocument();
  await button('뒤로').click();
  await openRoom('여행');
  await expect.element(button('b.txt 첨부 취소')).toBeVisible();
  await expect.element(button('a.txt 첨부 취소')).not.toBeInTheDocument();
});

it('보내는 중에 진행률을 보여 주고, 취소하면 메시지를 보내지 않습니다', async () => {
  const { pc } = await openChat();
  let sentChunks = 0;
  const held = Promise.withResolvers<void>();
  pc.beforeChunk = async () => {
    sentChunks += 1;
    if (sentChunks > 1) await held.promise;
  };
  await pick('파일 고르기', [text('큰 파일.txt', 'a'.repeat(400_000))]);
  await userEvent.fill(input(), '정리해 줘');
  await send();
  await expect.element(page.getByText(/첨부 파일 보내는 중 49%/)).toBeVisible();
  await button('취소').click();
  await expect.element(page.getByText('정리해 줘')).not.toBeInTheDocument();
  held.resolve();
  await userEvent.fill(input(), '그냥 물어볼게');
  await send();
  await expect.poll(() => pc.sent()).toEqual(['그냥 물어볼게']);
});

it('보낼 수 없는 파일은 이유를 알리고 나머지만 넣습니다', async () => {
  await openChat();
  await pick('파일 고르기', [
    new File([], '빈.txt'),
    new File([new Uint8Array(20 * 1024 * 1024 + 1)], '큰.zip'),
    new File(['x'], '깨진.png', { type: 'image/png' }),
    text('정상.txt'),
  ]);
  await expect.element(page.getByText(/깨진\.png.*열 수 없는 사진/).first()).toBeVisible();
  await expect.element(button('정상.txt 첨부 취소')).toBeVisible();
  expect(document.querySelectorAll('[aria-label="첨부한 파일"] li')).toHaveLength(1);
  await pick(
    '파일 고르기',
    Array.from({ length: MAX_ATTACHMENTS }, (_, index) => text(`${index}.txt`)),
  );
  await expect.element(page.getByText(/10개까지/).first()).toBeVisible();
  await expect
    .poll(() => document.querySelectorAll('[aria-label="첨부한 파일"] li').length)
    .toBe(MAX_ATTACHMENTS);
});

it('시트가 다 사라지기 전에는 뒤의 버튼을 누를 수 없습니다', async () => {
  // 사라지는 시트의 바깥을 누르면 그 버튼으로 새로 연 시트가 바로 닫힙니다.
  await openChat();
  await button('파일 첨부').click();
  await button('닫기').click();
  const attach = document.querySelector('button[aria-label="파일 첨부"]');
  if (!attach) throw new Error('첨부 버튼이 없습니다.');
  const { x, y, width, height } = attach.getBoundingClientRect();
  let frames = 0;
  while (document.querySelector('[role=dialog]')) {
    const hit = document.elementFromPoint(x + width / 2, y + height / 2);
    expect(attach.contains(hit)).toBe(false);
    frames++;
    await new Promise(requestAnimationFrame);
  }
  expect(frames).toBeGreaterThan(0);
});
