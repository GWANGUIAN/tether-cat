import { useLayoutEffect, useRef } from 'react';

/** 탭들이 스크롤 영역 하나를 함께 씁니다. 탭마다 보던 자리를 기억해 돌아왔을 때 그대로 보여 줍니다. */
export function useTabScroll<Tab extends string>(tab: Tab, onTabChange: (tab: Tab) => void) {
  const scroller = useRef<HTMLElement>(null);
  const positions = useRef(new Map<Tab, number>());
  const shownTab = useRef(tab);

  useLayoutEffect(() => {
    // React는 탭이 그대로여도 효과를 다시 실행할 수 있습니다. 그때는 보던 자리를 건드리지 않습니다.
    if (!scroller.current || shownTab.current === tab) return;
    shownTab.current = tab;
    scroller.current.scrollTop = positions.current.get(tab) ?? 0;
  }, [tab]);

  /** 지금 탭을 다시 고르면 맨 위로 올라갑니다. */
  const selectTab = (next: Tab) => {
    if (next === tab) {
      scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // 내용이 바뀐 뒤에는 높이가 달라져 보던 자리를 알 수 없습니다.
    positions.current.set(tab, scroller.current?.scrollTop ?? 0);
    onTabChange(next);
  };
  return { scroller, selectTab };
}
