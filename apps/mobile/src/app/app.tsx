import { useEffect, useSyncExternalStore } from 'react';
import { PairingScreen } from '../features/pairing/index.js';
import { goBack } from '../lib/back-stack.js';
import { usePlatform } from '../lib/platform-context.js';
import { Home } from './home.js';
import type { Session } from './session.js';

export function App({ session }: { session: Session }) {
  const platform = usePlatform();
  const state = useSyncExternalStore(session.state.subscribe, session.state.get);
  useEffect(() => platform.onBack(goBack), [platform]);

  if (state.status === 'unpaired') {
    return <PairingScreen notice={state.notice} onPaired={(record) => session.pair(record)} />;
  }
  return (
    <Home client={state.client} pcName={state.pcName} onUnpair={() => void session.unpair()} />
  );
}
