import type { ApprovalFrameProps } from '@tethercat/chat';
import { tr } from '@tethercat/protocol';
import { useToast } from '@tethercat/ui';
import { type KeyboardEvent, type MouseEvent, useEffect, useRef } from 'react';

/** 카드가 보인 뒤 내용을 읽기에 너무 짧은 시간입니다. 다른 것을 누르려던 손도 이 안에 멈춥니다. */
const SETTLE_MS = 1000;
/** 다른 프로그램에서 이 창을 누르며 돌아온 첫 클릭입니다. */
const FOCUS_MS = 400;

const allowButton = (target: EventTarget) =>
  target instanceof Element ? target.closest('[data-allows]') : null;

/**
 * 허용은 카드를 보고 직접 눌렀을 때만 보냅니다. Enter로는 허용하지 않고, 방금 나타난 카드와 창으로 막
 * 돌아온 클릭도 받지 않습니다. 거절은 막지 않습니다. 이유와 남은 위험은
 * docs/adr/0024-desktop-chat.md에 있습니다.
 */
export function ApprovalGuard({ isPending, children }: ApprovalFrameProps) {
  const frame = useRef<HTMLDivElement>(null);
  /** 답할 수 있는 카드가 화면에 보이기 시작한 때입니다. */
  const shownAt = useRef(Infinity);
  const focusedAt = useRef(-Infinity);
  const toast = useToast();

  useEffect(() => {
    const element = frame.current;
    if (!isPending || !element) return undefined;
    const observer = new IntersectionObserver((entries) => {
      // 여러 번의 결과가 한꺼번에 오면 마지막이 지금 상태입니다.
      const entry = entries.at(-1);
      if (entry) shownAt.current = entry.isIntersecting ? performance.now() : Infinity;
    });
    observer.observe(element);
    const noteFocus = () => {
      focusedAt.current = performance.now();
    };
    window.addEventListener('focus', noteFocus);
    return () => {
      observer.disconnect();
      window.removeEventListener('focus', noteFocus);
      shownAt.current = Infinity;
    };
  }, [isPending]);

  const checkClick = (event: MouseEvent) => {
    if (!allowButton(event.target)) return;
    const now = performance.now();
    const isSettled = now - shownAt.current >= SETTLE_MS && now - focusedAt.current >= FOCUS_MS;
    if (event.nativeEvent.isTrusted && isSettled) return;
    event.preventDefault();
    event.stopPropagation();
    toast({
      title: tr('내용을 확인한 뒤 한 번 더 눌러 주세요', 'Check the details, then click once more'),
    });
  };
  const checkKey = (event: KeyboardEvent) => {
    if (!allowButton(event.target)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat)
        toast({
          title: tr(
            'Enter로는 허용하지 않아요. Space를 눌러 주세요',
            'Enter doesn’t allow this. Press Space',
          ),
        });
    } else if (event.repeat) event.preventDefault();
  };
  return (
    <div ref={frame} onClickCapture={checkClick} onKeyDownCapture={checkKey}>
      {children}
    </div>
  );
}
