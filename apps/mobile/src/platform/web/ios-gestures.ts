const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 10;
const SCROLL_END_MS = 120;

/** 아이폰의 Safari는 길게 눌러도 `contextmenu`를 보내지 않습니다. 같은 이벤트를 만들어 보냅니다. */
export function sendContextMenuOnLongPress(target: Document): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start = { x: 0, y: 0 };
  let isOpened = false;
  const cancel = () => clearTimeout(timer);
  target.addEventListener(
    'touchstart',
    (event) => {
      cancel();
      isOpened = false;
      const [touch] = event.touches;
      const { target: pressed } = event;
      if (!touch || event.touches.length > 1 || !pressed) return;
      // 입력창에서는 Safari의 붙여넣기 메뉴를 그대로 씁니다.
      if (pressed instanceof Element && pressed.closest('input, textarea')) return;
      start = { x: touch.clientX, y: touch.clientY };
      timer = setTimeout(() => {
        const menu = new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: start.x,
          clientY: start.y,
        });
        isOpened = !pressed.dispatchEvent(menu);
      }, LONG_PRESS_MS);
    },
    { passive: true },
  );
  target.addEventListener(
    'touchmove',
    ({ touches: [touch] }) => {
      if (!touch) return;
      const distance = Math.hypot(touch.clientX - start.x, touch.clientY - start.y);
      if (distance > MOVE_TOLERANCE_PX) cancel();
    },
    { passive: true },
  );
  target.addEventListener('touchcancel', cancel);
  target.addEventListener(
    'touchend',
    (event) => {
      cancel();
      // 메뉴를 연 손가락을 뗄 때 아래에 있던 링크나 버튼이 눌리지 않게 합니다.
      if (isOpened && event.cancelable) event.preventDefault();
      isOpened = false;
    },
    { passive: false },
  );
}

/** `scrollend`가 없는 iOS 26.1 이하에서 스크롤이 멈추면 대신 보냅니다. */
export function sendScrollEnd(target: Document): void {
  if ('onscrollend' in window) return;
  const timers = new WeakMap<EventTarget, ReturnType<typeof setTimeout>>();
  target.addEventListener(
    'scroll',
    ({ target: scrolled }) => {
      if (!scrolled) return;
      clearTimeout(timers.get(scrolled));
      timers.set(
        scrolled,
        setTimeout(() => scrolled.dispatchEvent(new Event('scrollend')), SCROLL_END_MS),
      );
    },
    { capture: true, passive: true },
  );
}
