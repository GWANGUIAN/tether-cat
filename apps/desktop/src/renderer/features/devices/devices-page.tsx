import { DeviceMobileIcon } from '@phosphor-icons/react';
import { localeTag } from '@tethercat/i18n';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
  Button,
  DeviceTile,
  Dialog,
  DialogContent,
  DialogTrigger,
  EmptyState,
  List,
  Mascot,
} from '@tethercat/ui';
import { useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';
import { PhoneSetup } from './phone-setup.js';
import { t } from '../../../messages/index.js';

type Device = AppState['devices'][number];

export function DevicesPage({ state: { devices, pairing } }: { state: AppState }) {
  return (
    <>
      <p className="text-label text-text-muted">{t('devices.connected-phones-can-see')}</p>
      {devices.length > 0 ? (
        <List variant="card" aria-label={t('devices.connected-phones')}>
          {devices.map((device) => (
            <DeviceRow key={device.id} device={device} />
          ))}
        </List>
      ) : (
        <EmptyState
          image={<Mascot pose="connect" size={140} />}
          title={t('devices.no-phones-connected')}
          description={t('devices.choose-connect-phone-and-well', { appName })}
        />
      )}
      <PairButton pairing={pairing} />
    </>
  );
}

function PairButton({ pairing }: Pick<AppState, 'pairing'>) {
  const [open, setOpen] = useState(false);
  const guard = useUnsavedGuard(pairing.status === 'waiting' || pairing.status === 'confirm');
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" icon={<DeviceMobileIcon weight="bold" />}>
          {t('devices.connect-phone')}
        </Button>
      </DialogTrigger>
      <DialogContent title={t('devices.connect-phone')} closeLabel={t('devices.close')} {...guard}>
        <PhoneSetup pairing={pairing} />
      </DialogContent>
    </Dialog>
  );
}

const dateFormat = new Intl.DateTimeFormat(localeTag(), {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function lastSeenText({ online, lastSeenAt, pairedAt }: Device): string {
  if (online) return t('devices.online-now');
  return lastSeenAt === null
    ? t('devices.connected-date', { date: dateFormat.format(pairedAt) })
    : t('devices.last-online-date', { date: dateFormat.format(lastSeenAt) });
}

function DeviceRow({ device }: { device: Device }) {
  const revoke = useAction(() => unwrap(desktop.revokeDevice({ id: device.id })));
  return (
    <DeviceTile
      kind="phone"
      name={device.name}
      status={device.online ? 'connected' : 'disconnected'}
      statusLabel={device.online ? t('devices.online') : t('devices.offline')}
      lastSeen={lastSeenText(device)}
      action={
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="secondary" size="sm" loading={revoke.pending}>
              {t('devices.disconnect')}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent
            title={t('devices.disconnect-name', { name: device.name })}
            description={t('devices.this-phone-is-disconnected-right')}
            cancelLabel={t('devices.cancel')}
            actionLabel={t('devices.disconnect')}
            tone="danger"
            onAction={revoke.run}
          />
        </AlertDialog>
      }
    />
  );
}
