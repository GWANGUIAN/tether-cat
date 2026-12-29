import { AppErrorException } from '@tethercat/protocol';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useToast } from '@tethercat/ui';
import type { AppState, PageId } from '../../shared/app-state.js';
import type { DesktopApi, IpcResult } from '../../shared/ipc-contract.js';

declare global {
  interface Window {
    /** preload가 공개합니다. */
    readonly tethercat: DesktopApi;
  }
}

export const desktop = window.tethercat;

/** 실패하면 사용자에게 보일 문구가 담긴 `AppErrorException`을 던집니다. */
export async function unwrap<T>(result: Promise<IpcResult<T>>): Promise<T> {
  const settled = await result;
  if (!settled.ok) throw new AppErrorException(settled.error);
  return settled.value;
}

export function errorMessage(error: unknown): string {
  return error instanceof AppErrorException ? error.appError.message : '문제가 생겼습니다.';
}

let current: AppState | undefined;
const listeners = new Set<() => void>();
const publish = (state: AppState) => {
  current = state;
  for (const listener of listeners) listener();
};
desktop.onState(publish);

let currentPage: PageId | 'dev' = 'status';
/** 트레이 메뉴가 연 화면은 상태를 받기 전에도 올 수 있어 화면 밖에 둡니다. */
export const openPage = (page: PageId | 'dev') => {
  currentPage = page;
  for (const listener of listeners) listener();
};
desktop.onNavigate((destination) => {
  if ('page' in destination) openPage(destination.page);
});
export const useCurrentPage = () => useSyncExternalStore(subscribe, () => currentPage);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 처음 불러오는 동안은 `undefined`입니다. */
export function useAppState(): { state: AppState | undefined; error: string | undefined } {
  const state = useSyncExternalStore(subscribe, () => current);
  const [error, setError] = useState<string>();
  useEffect(() => {
    unwrap(desktop.getState()).then(
      // 기다리는 동안 더 새로운 상태를 받았으면 그대로 둡니다.
      (loaded) => {
        if (!current) publish(loaded);
      },
      (reason: unknown) => setError(errorMessage(reason)),
    );
  }, []);
  return { state, error };
}

/** 버튼 하나가 하는 일입니다. 실행 중인지 알려 주고, 실패하면 알림을 띄웁니다. */
export function useAction<A extends unknown[]>(
  action: (...args: A) => Promise<void>,
): { run: (...args: A) => void; pending: boolean } {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const run = (...args: A) => {
    if (pending) return;
    setPending(true);
    action(...args)
      .catch((error: unknown) => toast({ title: errorMessage(error), tone: 'danger' }))
      .finally(() => setPending(false));
  };
  return { run, pending };
}
