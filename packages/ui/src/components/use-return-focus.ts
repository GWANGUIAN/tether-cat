import { useRef } from 'react';

/** 돌아갈 곳이 사라졌을 때 초점을 받을 요소에 붙이는 표시입니다. */
const FALLBACK = '[data-default-focus]';
const OPEN_DIALOG = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

/**
 * 버튼 없이 상태로 여는 대화상자는 닫을 때 초점이 사라집니다. 열기 직전에 있던 곳으로 되돌리고, 그곳이
 * 없어졌으면 앱이 정한 곳에 둡니다.
 */
export function useReturnFocus() {
  const previous = useRef<Element | null>(null);
  return {
    onOpenAutoFocus: () => {
      previous.current = document.activeElement;
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      const { current } = previous;
      const canReturn = current?.isConnected === true && current !== document.body;
      const target = canReturn ? current : document.querySelector(FALLBACK);
      // 닫히는 사이에 다른 대화상자가 열렸으면 그 안의 초점을 빼앗지 않습니다.
      const opened = [...document.querySelectorAll(OPEN_DIALOG)].at(-1);
      if (opened && !opened.contains(target)) return;
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    },
  };
}
