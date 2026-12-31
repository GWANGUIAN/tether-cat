import {
  ClockIcon,
  DeviceMobileIcon,
  FolderIcon,
  GearSixIcon,
  IdentificationCardIcon,
  NotePencilIcon,
  PlugsIcon,
  PulseIcon,
} from '@phosphor-icons/react';
import { UsageLimits } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { cn, Dialog, WindowDialogContent } from '@tethercat/ui';
import type { ReactNode } from 'react';
import type { AppState, PageId } from '../../shared/app-state.js';
import { ConnectorsPage } from '../features/connectors/index.js';
import { DevicesPage } from '../features/devices/index.js';
import { MyInfoPage } from '../features/my-info/index.js';
import { SchedulesPage } from '../features/schedules/index.js';
import { SettingsPage } from '../features/settings/index.js';
import { StatusPage } from '../features/status/index.js';
import { TemplatesPage } from '../features/templates/index.js';
import { WorkspacesPage } from '../features/workspaces/index.js';
import { closeSettings, openSettings } from '../lib/navigation.js';
import { useUnsavedGuard } from '../lib/use-unsaved-guard.js';
import { t } from '../../messages/index.js';

const pages = [
  { id: 'status', label: t('app.status'), Icon: PulseIcon },
  { id: 'devices', label: t('app.phones'), Icon: DeviceMobileIcon },
  { id: 'workspaces', label: t('app.folders'), Icon: FolderIcon },
  { id: 'connectors', label: t('app.connectors'), Icon: PlugsIcon },
  { id: 'schedules', label: t('app.schedules'), Icon: ClockIcon },
  { id: 'templates', label: t('app.saved-requests'), Icon: NotePencilIcon },
  { id: 'my-info', label: t('app.my-info'), Icon: IdentificationCardIcon },
  { id: 'settings', label: t('app.settings'), Icon: GearSixIcon },
] as const satisfies readonly { id: PageId; label: string; Icon: unknown }[];

export interface SettingsWindowProps {
  state: AppState;
  client: SyncClient;
  page: PageId | undefined;
  onOpenRoom: (roomId: string) => void;
}

/** 채팅 위에 뜨는 설정 창입니다. 닫으면 채팅은 그대로 있습니다. */
export function SettingsWindow({ state, client, page, onOpenRoom }: SettingsWindowProps) {
  const isPairing = state.pairing.status === 'waiting' || state.pairing.status === 'confirm';
  const guard = useUnsavedGuard(isPairing);
  const openRoom = (roomId: string) => {
    closeSettings();
    onOpenRoom(roomId);
  };
  return (
    <Dialog open={page !== undefined} onOpenChange={(open) => !open && closeSettings()}>
      {page !== undefined && (
        <WindowDialogContent
          label={t('app.settings')}
          title={pages.find(({ id }) => id === page)?.label}
          closeLabel={t('app.close-settings')}
          nav={<Menu current={page} />}
          {...guard}
        >
          <div
            key={page}
            className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-7 pt-1 pb-7 *:shrink-0"
          >
            <Page page={page} state={state} client={client} onOpenRoom={openRoom} />
          </div>
        </WindowDialogContent>
      )}
    </Dialog>
  );
}

function Menu({ current }: { current: PageId }) {
  return (
    <nav
      aria-label={t('app.settings-menu')}
      className="flex w-46 shrink-0 flex-col gap-0.5 overflow-y-auto bg-surface p-3"
    >
      {pages.map(({ id, label, Icon }) => {
        const isCurrent = id === current;
        return (
          <button
            key={id}
            type="button"
            onClick={() => openSettings(id)}
            className={cn(
              'focus-ring flex min-h-9 shrink-0 items-center gap-2.5 rounded-sm px-2.5 text-left text-label font-medium',
              isCurrent
                ? 'bg-primary-soft text-primary-strong'
                : 'text-text-muted hover:bg-surface-strong',
            )}
            {...(isCurrent && { 'aria-current': 'page' })}
          >
            <Icon aria-hidden weight={isCurrent ? 'fill' : 'regular'} className="size-4.5" />
            {label}
          </button>
        );
      })}
    </nav>
  );
}

function Page({
  page,
  state,
  client,
  onOpenRoom,
}: Omit<SettingsWindowProps, 'page'> & { page: PageId }): ReactNode {
  switch (page) {
    case 'status':
      return (
        <>
          <StatusPage state={state} />
          {state.claude.account.status === 'signed_in' && <UsageLimits client={client} />}
        </>
      );
    case 'devices':
      return <DevicesPage state={state} />;
    case 'workspaces':
      return <WorkspacesPage state={state} />;
    case 'connectors':
      return <ConnectorsPage state={state} />;
    case 'schedules':
      return <SchedulesPage client={client} onOpenRoom={onOpenRoom} />;
    case 'templates':
      return <TemplatesPage client={client} />;
    case 'my-info':
      return <MyInfoPage client={client} />;
    case 'settings':
      return <SettingsPage state={state} />;
  }
}
