import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { LockCover, LockScreen } from '../features/app-lock/index.js';
import { PairingScreen } from '../features/pairing/index.js';
import { goBack } from '../lib/back-stack.js';
import { usePlatform } from '../lib/platform-context.js';
import { Home } from './home.js';
import type { Session } from './session.js';

export function App({ session }: { session: Session }) {
  const platform = usePlatform();
  const state = useSyncExternalStore(session.state.subscribe, session.state.get);
  const { isLocked, isCovered } = useSyncExternalStore(
    session.lock.state.subscribe,
    session.lock.state.get,
  );
  const arrival = useSyncExternalStore(session.arrival.subscribe, session.arrival.get);
  /** 잠긴 동안에는 대화를 그리지 않으므로, 풀었을 때 다시 열 방을 기억합니다. */
  const openedRoomId = useRef<string>(undefined);
  const finishArrival = useCallback(() => session.arrival.set(undefined), [session]);
  const rememberRoom = useCallback((roomId: string | undefined) => {
    openedRoomId.current = roomId;
  }, []);
  useEffect(() => platform.onBack(goBack), [platform]);

  if (state.status === 'unpaired') {
    return <PairingScreen notice={state.notice} onPaired={(record) => session.pair(record)} />;
  }
  const unpair = () => void session.unpair();
  if (isLocked) return <LockScreen lock={session.lock} onUnpair={unpair} />;
  return (
    <>
      <Home
        client={state.client}
        notifications={state.notifications}
        attachments={state.attachments}
        lock={session.lock}
        pcName={state.pcName}
        arrival={arrival}
        onArrivalHandled={finishArrival}
        openedRoomId={openedRoomId}
        onRoomChange={rememberRoom}
        onUnpair={unpair}
      />
      {isCovered && <LockCover />}
    </>
  );
}
