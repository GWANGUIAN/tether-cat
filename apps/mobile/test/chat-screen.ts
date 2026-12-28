import { expect } from 'vitest';
import { page, userEvent } from 'vitest/browser';

/** 대화 화면을 사용자가 보는 것처럼 읽고 다룹니다. */

export async function openRoom(title: string): Promise<void> {
  await page.getByRole('button', { name: title }).first().click();
  await expect.element(page.getByRole('button', { name: '뒤로' })).toBeVisible();
}

export function scroller(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-chat-scroller]');
  if (!element) throw new Error('대화가 보이지 않습니다.');
  return element;
}

export const input = () => page.getByRole('textbox', { name: '메시지' });

export async function send(text: string): Promise<void> {
  await userEvent.fill(input(), text);
  await page.getByRole('button', { name: '보내기', exact: true }).click();
}

export const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
/** 배치와 그리기가 모두 끝날 때까지 기다립니다. */
export async function settle(frames = 4): Promise<void> {
  for (let i = 0; i < frames; i++) await frame();
}

/** 방을 연 뒤에 이어서 그리거나 불러오는 줄이 모두 나올 때까지 기다립니다. */
export async function settleRows(): Promise<void> {
  let [count, still] = [0, 0];
  while (still < 20) {
    await frame();
    const next = document.querySelectorAll('[data-row]').length;
    still = next === count ? still + 1 : 0;
    count = next;
  }
}

export async function scrollTo(distanceFromBottom: number): Promise<void> {
  scroller().scrollTop = -distanceFromBottom;
  await settle();
}

/** `text`가 있는 줄의 화면 위쪽에서의 위치입니다. */
export function topOf(text: string): number {
  const row = [...document.querySelectorAll<HTMLElement>('[data-row]')].find((element) =>
    element.textContent.includes(text),
  );
  if (!row) throw new Error(`"${text}"가 없습니다.`);
  return row.getBoundingClientRect().top;
}

/** 화면 가운데쯤에 보이는 줄입니다. */
export function middleRow(): HTMLElement {
  const { top, height, left, width } = scroller().getBoundingClientRect();
  const found = document
    .elementsFromPoint(left + width / 2, top + height / 2)
    .find((element) => element.closest('[data-row]'))
    ?.closest<HTMLElement>('[data-row]');
  const row = found ?? visibleRows()[0];
  if (!row) throw new Error('보이는 줄이 없습니다.');
  return row;
}

export function visibleRows(): HTMLElement[] {
  const view = scroller().getBoundingClientRect();
  return [...scroller().querySelectorAll<HTMLElement>('[data-row]')].filter((row) => {
    const { top, bottom } = row.getBoundingClientRect();
    return bottom > view.top && top < view.bottom;
  });
}
