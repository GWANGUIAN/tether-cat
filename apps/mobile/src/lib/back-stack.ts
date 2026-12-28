import { useEffect, useEffectEvent } from 'react';

const handlers: (() => void)[] = [];

/** 뒤로 가기를 누르면 가장 나중에 열린 것부터 닫습니다. 닫을 것이 없으면 `false`입니다. */
export function goBack(): boolean {
  const close = handlers.at(-1);
  close?.();
  return close !== undefined;
}

/** `active`인 동안 뒤로 가기를 누르면 `onBack`을 부릅니다. */
export function useBack(active: boolean, onBack: () => void): void {
  const close = useEffectEvent(onBack);
  useEffect(() => {
    if (!active) return undefined;
    const handler = () => close();
    handlers.push(handler);
    return () => {
      handlers.splice(handlers.indexOf(handler), 1);
    };
  }, [active]);
}
