import { expect } from 'storybook/test';

/** 끝이 있는 모션이 모두 멈출 때까지 기다립니다. */
export async function waitForMotion(): Promise<void> {
  // Radix는 상태를 바꾼 다음 프레임에 모션을 시작합니다.
  await nextFrame();
  await nextFrame();
  const finite = document
    .getAnimations()
    .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity);
  // 도중에 닫힌 요소의 모션은 취소되며 실패로 끝나지만, 멈춘 것은 같습니다.
  await Promise.allSettled(finite.map((animation) => animation.finished));
}

function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

/** 화면이 옆으로 밀리거나, 글이 상자 밖으로 넘치거나 가려지지 않았는지 확인합니다. */
export async function expectNothingIsCut(): Promise<void> {
  const problems: string[] = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) {
    problems.push(`화면 폭 ${String(root.clientWidth)}, 내용 폭 ${String(root.scrollWidth)}`);
  }
  for (const element of document.body.querySelectorAll<HTMLElement>('*')) {
    if (!hasOwnText(element) || !element.checkVisibility({ checkOpacity: true })) continue;
    if (element.closest('[aria-hidden="true"], [data-allow-scroll-x]')) continue;
    if (isForScreenReader(element)) continue;
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    if (text.width < 2) continue;
    if (text.left < -1 || text.right > root.clientWidth + 1) {
      problems.push(`화면 밖: ${describe(element)}`);
      continue;
    }
    const cutter = findCutter(element, text);
    if (cutter) problems.push(`가려짐: ${describe(element)} (${cutter.className.slice(0, 80)})`);
  }
  await expect(problems.join('\n')).toBe('');
}

/** 1px로 접어 화면 낭독기에만 들려주는 글입니다. */
function isForScreenReader(element: HTMLElement): boolean {
  for (let box: HTMLElement | null = element; box; box = box.parentElement) {
    if (
      box.offsetWidth <= 1 &&
      box.offsetHeight <= 1 &&
      getComputedStyle(box).overflow === 'hidden'
    )
      return true;
  }
  return false;
}

/** 스크롤해도 볼 수 없게 글을 자르는 상위 요소를 찾습니다. */
function findCutter(element: HTMLElement, text: DOMRect): HTMLElement | null {
  for (let box: HTMLElement | null = element; box; box = box.parentElement) {
    const style = getComputedStyle(box);
    const area = box.getBoundingClientRect();
    if (style.overflowX !== 'visible') {
      const isOutside = text.left < area.left - 1 || text.right > area.right + 1;
      if (isOutside) return style.overflowX === 'hidden' || style.overflowX === 'clip' ? box : null;
    }
    if (style.overflowY === 'auto' || style.overflowY === 'scroll') return null;
    if (style.overflowY !== 'visible') {
      if (text.top < area.top - 1 || text.bottom > area.bottom + 1) return box;
    }
  }
  return null;
}

function hasOwnText(element: HTMLElement): boolean {
  return [...element.childNodes].some(
    (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() !== '',
  );
}

function describe(element: HTMLElement): string {
  return `<${element.tagName.toLowerCase()}> "${element.textContent.trim().slice(0, 30)}"`;
}
