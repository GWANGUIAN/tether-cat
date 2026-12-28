import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Dictation, DictationEnd } from '../src/platform/index.js';
import { input, openRoom } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openSyncedApp } from './render-app.js';

const button = (name: string) => page.getByRole('button', { name, exact: true });

/** 폰의 음성 인식 앱을 흉내 냅니다. */
function fakeDictation(isAvailable = true) {
  const calls: string[] = [];
  let ended = Promise.withResolvers<DictationEnd>();
  let onHeard: ((text: string) => void) | undefined;
  const dictation: Dictation = {
    isAvailable: async () => isAvailable,
    listen: (onText) => {
      calls.push('listen');
      ended = Promise.withResolvers();
      onHeard = onText;
      return {
        stop: () => void calls.push('stop'),
        cancel: () => void calls.push('cancel'),
        ended: ended.promise,
      };
    },
  };
  return {
    dictation,
    calls,
    hear: (text: string) => onHeard?.(text),
    end: (reason: DictationEnd) => ended.resolve(reason),
  };
}

async function openChat(speech: ReturnType<typeof fakeDictation>) {
  const pc = new FakePc();
  pc.addRoom({ title: '회의록', count: 2 });
  await openSyncedApp(pc, { dictation: speech.dictation });
  await openRoom('회의록');
  return pc;
}

it('처음에 한 번만 알리고, 들은 글을 보내지 않고 입력창에 넣어 고칠 수 있게 합니다', async () => {
  const speech = fakeDictation();
  const pc = await openChat(speech);
  await button('음성으로 입력').click();
  await expect.element(page.getByText(/음성이 그 회사의 서버로 전송될 수 있습니다/)).toBeVisible();
  expect(speech.calls).toEqual([]);
  await button('취소').click();
  await button('음성으로 입력').click();
  await button('계속').click();
  await expect.element(button('음성 입력 끝내기')).toBeVisible();
  speech.hear('내일 회의');
  speech.hear('내일 회의를 정리해 줘');
  await button('음성 입력 끝내기').click();
  expect(speech.calls).toEqual(['listen', 'stop']);
  speech.end('done');
  await expect.element(button('보내기')).toBeEnabled();
  await expect.element(input()).toHaveValue('내일 회의를 정리해 줘');
  expect(pc.sent()).toEqual([]);

  await userEvent.fill(input(), '오늘 회의를 정리해 줘');
  await button('보내기').click();
  await expect.poll(() => pc.sent()).toEqual(['오늘 회의를 정리해 줘']);
  // 다음부터는 묻지 않고 바로 듣습니다.
  await button('음성으로 입력').click();
  await expect.element(button('음성 입력 끝내기')).toBeVisible();
});

it('듣는 중에 직접 고치거나 방을 나가면 그만 듣습니다', async () => {
  localStorage.setItem('dictation-noticed', '1');
  const speech = fakeDictation();
  await openChat(speech);
  await button('음성으로 입력').click();
  speech.hear('여행');
  await expect.element(input()).toHaveValue('여행');
  await userEvent.fill(input(), '여행 일정');
  expect(speech.calls).toEqual(['listen', 'cancel']);
  await expect.element(button('보내기')).toBeVisible();
  await userEvent.fill(input(), '');
  await button('음성으로 입력').click();
  await button('뒤로').click();
  await expect.poll(() => speech.calls).toEqual(['listen', 'cancel', 'listen', 'cancel']);
});

it('알아듣지 못하거나 권한이 없으면 이유를 알립니다', async () => {
  localStorage.setItem('dictation-noticed', '1');
  const speech = fakeDictation();
  await openChat(speech);
  await button('음성으로 입력').click();
  speech.end('denied');
  await expect.element(page.getByText(/마이크 권한을 켜 주세요/)).toBeVisible();
  await expect.element(button('음성으로 입력')).toBeVisible();
});

it('음성 인식 앱이 없으면 버튼이 없고, 아이폰에는 키보드의 받아쓰기를 안내합니다', async () => {
  await openChat(fakeDictation(false));
  await expect.element(button('보내기')).toBeVisible();
  await expect.element(button('음성으로 입력')).not.toBeInTheDocument();
  await openSyncedApp(new FakePc());
  await page.getByRole('button', { name: '설정' }).click();
  await expect.element(page.getByText(/키보드의 마이크를 눌러/)).toBeVisible();
});
