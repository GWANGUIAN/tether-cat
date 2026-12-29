import type { ReadingPosition } from '@tethercat/client';

/** 손가락으로 거의 끝까지 내렸으면 맨 아래로 봅니다. */
export const NEAR_BOTTOM_PX = 24;

/**
 * 대화는 거꾸로 쌓은 영역이라 맨 아래가 0이고 위로 갈수록 작아집니다. 맨 아래에 있으면 새 글을 저절로
 * 따라가고, 아니면 브라우저가 보던 자리를 지킵니다.
 */
export const distanceFromBottom = (scroller: HTMLElement): number => -scroller.scrollTop;

export const isAtBottom = (scroller: HTMLElement): boolean =>
  distanceFromBottom(scroller) <= NEAR_BOTTOM_PX;

/** 화면 위쪽에 걸친 줄과, 화면 위쪽에서 그 줄까지의 거리입니다. */
export function readPosition(scroller: HTMLElement): ReadingPosition | undefined {
  const { top } = scroller.getBoundingClientRect();
  const rows = scroller.querySelectorAll<HTMLElement>('[data-seq]');
  // 스크롤할 때마다 부르므로 줄이 많아도 빠르게 찾도록 반씩 좁힙니다.
  let [from, to] = [0, rows.length];
  while (from < to) {
    const middle = Math.floor((from + to) / 2);
    if ((rows[middle]?.getBoundingClientRect().bottom ?? 0) > top) to = middle;
    else from = middle + 1;
  }
  const row = rows[from];
  if (!row) return undefined;
  return { seq: Number(row.dataset['seq']), offset: row.getBoundingClientRect().top - top };
}

/** `readPosition`으로 기억한 자리를 다시 보여 줍니다. 그 줄이 없으면 바로 뒤의 줄을 보여 줍니다. */
export function restorePosition(
  scroller: HTMLElement,
  { seq, offset }: ReadingPosition,
): HTMLElement | undefined {
  const rows = [...scroller.querySelectorAll<HTMLElement>('[data-seq]')];
  const exact = rows.find((row) => Number(row.dataset['seq']) === seq);
  const target = exact ?? rows.find((row) => Number(row.dataset['seq']) > seq);
  if (!target) return undefined;
  placeAt(scroller, target, exact ? offset : 0);
  return target;
}

/** `row`의 위쪽이 화면 위쪽에서 `offset`만큼 떨어지게 합니다. */
export function placeAt(scroller: HTMLElement, row: HTMLElement, offset: number): void {
  const distance = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  scroller.scrollTop += distance - offset;
}
