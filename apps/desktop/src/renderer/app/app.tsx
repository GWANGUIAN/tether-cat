import {
  DeviceMobileIcon,
  FolderIcon,
  GearSixIcon,
  PlugsIcon,
  PulseIcon,
  WrenchIcon,
} from '@phosphor-icons/react';
import { cn, EmptyState, Mascot, Spinner } from '@tethercat/ui';
import type { ReactNode } from 'react';
import type { AppState } from '../../shared/app-state.js';
import { ConnectorsPage } from '../features/connectors/index.js';
import { DevicesPage } from '../features/devices/index.js';
import { DevChatPage } from '../features/dev-chat/index.js';
import { Onboarding } from '../features/onboarding/index.js';
import { SettingsPage } from '../features/settings/index.js';
import { StatusPage } from '../features/status/index.js';
import { WorkspacesPage } from '../features/workspaces/index.js';
import { openPage, useAppState, useCurrentPage } from '../lib/desktop.js';
import { TitleBar } from './title-bar.js';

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
  if (error !== undefined) {
    return (
      <div className="grid h-full place-items-center">
        <EmptyState
          image={<Mascot pose="error" size={140} />}
          title="화면을 불러오지 못했습니다"
          description={error}
        />
      </div>
    );
  }
  if (!state) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner size="lg" label="불러오는 중" />
      </div>
    );
  }
  return state.onboarding === 'done' ? (
    <Main state={state} />
  ) : (
    <Onboarding state={state} step={state.onboarding} />
  );
}

const pages = [
  { id: 'status', label: '상태', Icon: PulseIcon, Page: StatusPage },
  { id: 'devices', label: '폰', Icon: DeviceMobileIcon, Page: DevicesPage },
  { id: 'workspaces', label: '폴더', Icon: FolderIcon, Page: WorkspacesPage },
  { id: 'connectors', label: '연동', Icon: PlugsIcon, Page: ConnectorsPage },
  { id: 'settings', label: '설정', Icon: GearSixIcon, Page: SettingsPage },
  { id: 'dev', label: '개발', Icon: WrenchIcon, Page: DevChatPage },
] as const;

function Main({ state }: { state: AppState }) {
  const currentId = useCurrentPage();
  const visiblePages = pages.filter(({ id }) => id !== 'dev' || state.app.devTools);
  const current = visiblePages.find((page) => page.id === currentId) ?? pages[0];
  return (
    <div className="flex h-full">
      <nav aria-label="메뉴" className="flex w-48 shrink-0 flex-col gap-1 bg-surface p-3">
        {visiblePages.map(({ id, label, Icon }) => {
          const isCurrent = id === current.id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => openPage(id)}
              className={cn(
                'pressable focus-ring flex min-h-11 items-center gap-3 rounded-md px-3 text-left text-label font-semibold',
                isCurrent
                  ? 'bg-primary-soft text-primary-strong'
                  : 'text-text-muted hover:bg-surface-strong',
              )}
              {...(isCurrent && { 'aria-current': 'page' })}
            >
              <Icon weight={isCurrent ? 'fill' : 'bold'} aria-hidden className="size-5" />
              {label}
            </button>
          );
        })}
      </nav>
      <PageFrame key={current.id} title={current.label}>
        <current.Page state={state} />
      </PageFrame>
    </div>
  );
}

function PageFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-2xl flex-col gap-6 px-8 pt-8 pb-12">
        <h1 className="text-title font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
