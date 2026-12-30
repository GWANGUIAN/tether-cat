import { createContext, useContext } from 'react';
import type { Pc } from './pc.js';

/** 화면 위에 뜨는 PC의 목록과 설정입니다. */
export type PcPanel =
  | { name: 'choose' }
  | { name: 'manage' }
  /** `manage`는 PC 관리에서 연 것으로, 닫으면 그리로 돌아갑니다. */
  | { name: 'pc' | 'rename' | 'remove'; pc: Pc; from?: 'manage' };

export interface PcsContextValue {
  /** 연결한 순서대로 있습니다. */
  pcs: readonly Pc[];
  /** 화면에 보이는 PC입니다. 요청을 보낼 PC는 이것으로 정하지 않고, 화면을 연 `client`를 씁니다. */
  current: Pc;
  select: (pc: Pc) => void;
  /** 다른 PC를 연결하는 화면을 엽니다. */
  add: () => void;
  remove: (pc: Pc) => Promise<void>;
  /** `undefined`면 닫습니다. */
  openPanel: (panel: PcPanel | undefined) => void;
}

export const PcsContext = createContext<PcsContextValue | null>(null);

export function usePcs(): PcsContextValue {
  const value = useContext(PcsContext);
  if (!value) throw new Error('PcsContext 안에서만 쓸 수 있습니다.');
  return value;
}
