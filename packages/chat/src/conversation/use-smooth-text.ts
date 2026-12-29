import { useEffect, useRef, useState } from 'react';

const FRAME_MS = 33;
/** 이보다 긴 답변은 다시 그리는 데 오래 걸려 덜 자주 그립니다. */
const LONG_TEXT = 4000;
const LONG_FRAME_MS = 100;

/** 묶음으로 도착한 글을 고르게 이어 보여 줍니다. 처음 보일 때 이미 있던 글과 완성된 글은 바로 보입니다. */
export function useSmoothText(text: string, streaming: boolean): string {
  const [length, setLength] = useState(text.length);
  const target = useRef(text.length);
  const isSmooth = streaming && !prefersReducedMotion();
  const isBehind = isSmooth && length < text.length;

  useEffect(() => {
    target.current = text.length;
  }, [text.length]);

  const frameMs = text.length > LONG_TEXT ? LONG_FRAME_MS : FRAME_MS;
  useEffect(() => {
    if (!isBehind) return undefined;
    const timer = setInterval(() => {
      // 많이 밀렸으면 더 빨리 따라갑니다.
      setLength((shown) => shown + Math.max(1, Math.ceil((target.current - shown) / 5)));
    }, frameMs);
    return () => clearInterval(timer);
  }, [isBehind, frameMs]);

  return isSmooth ? sliceWhole(text, length) : text;
}

/** 이모지처럼 두 자리를 쓰는 글자를 반으로 자르지 않습니다. */
function sliceWhole(text: string, length: number): string {
  const last = text.charCodeAt(length - 1);
  const isHalf = length < text.length && last >= 0xd800 && last <= 0xdbff;
  return text.slice(0, isHalf ? length - 1 : length);
}

const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
