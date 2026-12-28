import { useRef, type PointerEvent, type RefObject } from 'react';

/** 이만큼 내리거나, 빠르게 튕기면 닫습니다. */
const CLOSE_DISTANCE = 140;
const CLOSE_RATIO = 0.35;
const CLOSE_VELOCITY = 0.5; // px/ms

interface Drag {
  pointerId: number;
  startY: number;
  lastY: number;
  lastTime: number;
  velocity: number;
}

/**
 * 손잡이를 끌면 시트가 손가락을 따라가고, 충분히 내리면 닫습니다.
 * 위치는 React 상태 대신 CSS 변수로 바꿔 움직이는 동안 다시 그리지 않습니다.
 */
export function useSheetDrag(sheet: RefObject<HTMLElement | null>, onDismiss: () => void) {
  const drag = useRef<Drag | null>(null);

  const settle = () => {
    drag.current = null;
    sheet.current?.removeAttribute('data-dragging');
    sheet.current?.style.removeProperty('--sheet-offset');
  };

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const isOnControl =
        event.target instanceof Element && event.target.closest('button, a, input') !== null;
      if (event.button !== 0 || isOnControl || drag.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = {
        pointerId: event.pointerId,
        startY: event.clientY,
        lastY: event.clientY,
        lastTime: event.timeStamp,
        velocity: 0,
      };
      sheet.current?.setAttribute('data-dragging', '');
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const current = drag.current;
      if (current?.pointerId !== event.pointerId) return;
      const elapsed = event.timeStamp - current.lastTime;
      if (elapsed > 0) current.velocity = (event.clientY - current.lastY) / elapsed;
      current.lastY = event.clientY;
      current.lastTime = event.timeStamp;
      sheet.current?.style.setProperty(
        '--sheet-offset',
        `${String(resist(event.clientY - current.startY))}px`,
      );
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const current = drag.current;
      if (current?.pointerId !== event.pointerId) return;
      const distance = event.clientY - current.startY;
      const height = sheet.current?.offsetHeight ?? 0;
      const isFar = distance > Math.min(CLOSE_DISTANCE, height * CLOSE_RATIO);
      // 튕기다 멈춘 뒤 손을 떼면 튕긴 것으로 보지 않습니다.
      const isFlick =
        distance > 12 &&
        current.velocity > CLOSE_VELOCITY &&
        event.timeStamp - current.lastTime < 80;
      if (isFar || isFlick) {
        // 놓은 자리에서 이어서 내려가도록 위치는 그대로 둡니다.
        drag.current = null;
        onDismiss();
      } else {
        settle();
      }
    },
    onPointerCancel: settle,
  };
}

/** 위로는 조금만 따라가 끝에 닿았음을 알립니다. */
function resist(distance: number): number {
  return distance >= 0 ? distance : -Math.sqrt(-distance) * 1.5;
}
