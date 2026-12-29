import { useSyncExternalStore } from 'react';
import { z } from 'zod';

const KEY = 'sidebar';
export const SIDEBAR_WIDTH = { min: 240, max: 400, default: 280 } as const;
/** 이보다 좁은 창에서는 목록을 대화 위에 겹쳐 엽니다. */
export const NARROW_WINDOW = '(max-width: 839px)';

const savedSchema = z.object({
  width: z.number().min(SIDEBAR_WIDTH.min).max(SIDEBAR_WIDTH.max),
  isCollapsed: z.boolean(),
});

interface SidebarLayout extends z.infer<typeof savedSchema> {
  /** 좁은 창에서 겹쳐 연 상태입니다. 기억하지 않습니다. */
  isOverlayOpen: boolean;
}

function read(): z.infer<typeof savedSchema> {
  const initial = { width: SIDEBAR_WIDTH.default, isCollapsed: false };
  try {
    return savedSchema.catch(initial).parse(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return initial;
  }
}

let current: SidebarLayout = { ...read(), isOverlayOpen: false };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function changeSidebar(next: Partial<SidebarLayout>): void {
  current = { ...current, ...next };
  const { width, isCollapsed } = current;
  localStorage.setItem(KEY, JSON.stringify({ width, isCollapsed }));
  for (const listener of listeners) listener();
}

/** 넓은 창에서는 접고 펴고, 좁은 창에서는 겹쳐 열고 닫습니다. */
export function toggleSidebar(): void {
  if (matchMedia(NARROW_WINDOW).matches) changeSidebar({ isOverlayOpen: !current.isOverlayOpen });
  else changeSidebar({ isCollapsed: !current.isCollapsed });
}

export const useSidebarLayout = () => useSyncExternalStore(subscribe, () => current);
