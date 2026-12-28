import type { ReadingPosition, RoomOpening } from '@tethercat/client';
import {
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { usePlatform } from '../../lib/platform-context.js';
import {
  distanceFromBottom,
  isAtBottom,
  NEAR_BOTTOM_PX,
  placeAt,
  readPosition,
  restorePosition,
} from './scroll-position.js';

/** 첫 안 읽은 글 위에 앞의 대화를 이만큼 보여 줍니다. */
const UNREAD_LEAD_PX = 72;
/** 이보다 멀면 가까이 옮긴 뒤에 부드럽게 내려갑니다. 긴 대화를 모두 지나가지 않습니다. */
const SMOOTH_SCREENS = 2;
/** 맨 아래에서 이만큼 벗어나면 되돌아가는 버튼을 보여 줍니다. */
const AWAY_PX = 240;

export interface ChatScrollOptions {
  scroller: RefObject<HTMLDivElement | null>;
  /** 보여 줄 줄이 있습니다. */
  isReady: boolean;
  opening: RoomOpening;
  /** 화면을 나가거나 앱을 내릴 때 부릅니다. 맨 아래면 `undefined`입니다. */
  onLeave: (position: ReadingPosition | undefined) => void;
}

/** 처음 보여 줄 자리를 정하고, 맨 아래인지 알려 주고, 화면 폭이 바뀌어도 읽던 자리를 지킵니다. */
export function useChatScroll({ scroller, isReady, opening, onLeave }: ChatScrollOptions) {
  const [place, setPlace] = useState({ atBottom: false, isAway: false });
  const position = useRef<ReadingPosition | undefined>(undefined);
  /** 맨 아래로 내려가는 중입니다. 멀면 가까이 옮기고(`jumping`) 나서 부드럽게 내려갑니다(`gliding`). */
  const returning = useRef<'jumping' | 'gliding' | undefined>(undefined);
  const { keepsScrollPosition } = usePlatform();
  const leave = useEffectEvent(onLeave);
  const { position: savedPosition } = opening;

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || !isReady) return undefined;

    let rememberedTop = element.scrollTop;
    const remember = () => {
      rememberedTop = element.scrollTop;
      const isBottom = isAtBottom(element);
      position.current = isBottom ? undefined : readPosition(element);
      const isAway = distanceFromBottom(element) > AWAY_PX;
      setPlace((current) =>
        current.atBottom === isBottom && current.isAway === isAway
          ? current
          : { atBottom: isBottom, isAway },
      );
    };
    let frame = 0;
    /** 화면 밖의 줄도 실제 높이로 놓고 옮깁니다. 다음에 그린 뒤로는 브라우저가 그 높이를 기억합니다. */
    const move = (toPlace: () => void) => {
      element.toggleAttribute('data-measuring', true);
      toPlace();
      remember();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => element.removeAttribute('data-measuring'));
      });
    };
    const unread = element.querySelector<HTMLElement>('[data-unread]');
    if (savedPosition) move(() => restorePosition(element, savedPosition));
    else if (unread) move(() => placeAt(element, unread, UNREAD_LEAD_PX));
    else remember();

    const onScrollEnd = () => {
      if (returning.current === 'jumping') {
        returning.current = 'gliding';
        element.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      // 1~2px 어긋나 새 글을 따라가지 못하는 일이 없게 끝에 붙입니다. 끝을 1px 지나쳐 멈추기도 합니다.
      const distance = distanceFromBottom(element);
      if (distance !== 0 && (distance <= NEAR_BOTTOM_PX || returning.current)) {
        element.scrollTop = 0;
      }
      returning.current = undefined;
    };
    /** 내려가는 중에 손을 대면 멈춘 자리에 둡니다. */
    const stopReturning = () => {
      returning.current = undefined;
    };
    let { clientWidth: width } = element;
    const resized = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      // 폭이 바뀌면 모든 줄의 높이가 달라져 브라우저가 자리를 지키지 못합니다.
      const { current } = position;
      if (current) move(() => restorePosition(element, current));
    });
    resized.observe(element);
    const kept = new ResizeObserver(() => {
      const { current } = position;
      // 스크롤 알림이 아직 오지 않았으면 사용자가 옮긴 것이므로 되돌리지 않습니다.
      if (element.scrollTop !== rememberedTop) remember();
      else if (current && !returning.current) restorePosition(element, current);
    });
    if (!keepsScrollPosition) {
      kept.observe(element);
      if (element.firstElementChild) kept.observe(element.firstElementChild);
    }
    const onHide = () => {
      if (document.hidden) leave(position.current);
    };
    element.addEventListener('scroll', remember, { passive: true });
    element.addEventListener('scrollend', onScrollEnd);
    element.addEventListener('pointerdown', stopReturning, { passive: true });
    document.addEventListener('visibilitychange', onHide);
    return () => {
      cancelAnimationFrame(frame);
      element.removeAttribute('data-measuring');
      resized.disconnect();
      kept.disconnect();
      element.removeEventListener('scroll', remember);
      element.removeEventListener('scrollend', onScrollEnd);
      element.removeEventListener('pointerdown', stopReturning);
      document.removeEventListener('visibilitychange', onHide);
      leave(isAtBottom(element) ? undefined : readPosition(element));
    };
  }, [scroller, isReady, savedPosition, keepsScrollPosition]);

  const scrollToBottom = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    const near = element.clientHeight * SMOOTH_SCREENS;
    if (distanceFromBottom(element) > near) {
      // 옮기기가 끝났다는 `scrollend`를 받은 뒤에 내려갑니다. 바로 이어서 부르면 그 신호를 다 내려온
      // 것으로 보고 단번에 끝에 붙입니다.
      returning.current = 'jumping';
      element.scrollTo({ top: -near, behavior: 'instant' });
      return;
    }
    returning.current = distanceFromBottom(element) > 0 ? 'gliding' : undefined;
    element.scrollTo({ top: 0, behavior: 'smooth' });
  }, [scroller]);

  return { ...place, scrollToBottom };
}

/** 앱이 화면에 보이는 동안만 `true`입니다. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}
