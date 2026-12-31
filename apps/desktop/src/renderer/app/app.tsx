import { EmptyState, Mascot, Spinner } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import type { AppState } from '../../shared/app-state.js';
import { Onboarding } from '../features/onboarding/index.js';
import { errorMessage, useAppState } from '../lib/desktop.js';
import { type ChatSession, openChatSession } from './chat-session.js';
import { Home } from './home.js';
import { TitleBar } from './title-bar.js';
import { t } from '../../messages/index.js';

export function App() {
  const { state, error } = useAppState();
  return (
    <div className="flex h-full flex-col">
      <TitleBar state={state} />
      <div className="min-h-0 flex-1">
        <Content state={state} error={error} />
      </div>
    </div>
  );
}

function Content({ state, error }: ReturnType<typeof useAppState>) {
  if (error !== undefined) return <LoadFailed>{error}</LoadFailed>;
  if (!state) return <Loading />;
  return state.onboarding === 'done' ? (
    <Main state={state} />
  ) : (
    <Onboarding state={state} step={state.onboarding} />
  );
}

function Main({ state }: { state: AppState }) {
  const [session, setSession] = useState<ChatSession>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let isCurrent = true;
    openChatSession().then(
      (opened) => isCurrent && setSession(opened),
      (reason: unknown) => isCurrent && setError(errorMessage(reason)),
    );
    return () => {
      isCurrent = false;
    };
  }, []);
  if (error !== undefined) return <LoadFailed>{error}</LoadFailed>;
  return session ? <Home state={state} {...session} /> : <Loading />;
}

function LoadFailed({ children }: { children: string }) {
  return (
    <div className="grid h-full place-items-center">
      <EmptyState
        image={<Mascot pose="error" size={140} />}
        title={t('app.couldnt-load-screen')}
        description={children}
      />
    </div>
  );
}

function Loading() {
  return (
    <div className="grid h-full place-items-center">
      <Spinner size="lg" label={t('app.loading')} />
    </div>
  );
}
