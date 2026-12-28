/** 주소창처럼 조금 달라지는 것과 키보드를 구분합니다. */
const KEYBOARD_MIN_PX = 120;

/**
 * 아이폰은 키보드가 올라와도 화면 높이(`dvh`)를 줄이지 않고 화면을 위로 밀어 올립니다. 보이는 높이를
 * CSS에 알려 안드로이드처럼 화면이 키보드 위까지만 차지하게 합니다. 쓰는 곳은 `web.css`입니다.
 */
export function followKeyboard(viewport: VisualViewport): void {
  const root = document.documentElement;
  const update = () => {
    const isOpen = root.clientHeight - viewport.height * viewport.scale > KEYBOARD_MIN_PX;
    root.toggleAttribute('data-keyboard', isOpen);
    if (!isOpen) {
      root.style.removeProperty('--visible-height');
      return;
    }
    root.style.setProperty('--visible-height', `${viewport.height}px`);
    // 화면을 이미 줄였으므로 밀어 올린 만큼 되돌립니다. 길어서 스크롤되는 화면은 그대로 둡니다.
    if (document.body.scrollHeight <= root.clientHeight) window.scrollTo(0, 0);
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
}
