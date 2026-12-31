import { DeviceMobileIcon } from '@phosphor-icons/react';
import { localeTag, tr } from '@tethercat/protocol';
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

type Device = AppState['devices'][number];

export function DevicesPage({ state: { devices, pairing } }: { state: AppState }) {
  return (
    <>
      <p className="text-label text-text-muted">
        {tr(
          '연결한 폰에서도 이 PC의 대화를 보고 일을 시킬 수 있습니다.',
          'Connected phones can see this PC’s chats and give it tasks too.',
        )}
      </p>
      {devices.length > 0 ? (
        <List variant="card" aria-label={tr('연결한 폰', 'Connected phones')}>
          {devices.map((device) => (
            <DeviceRow key={device.id} device={device} />
          ))}
        </List>
      ) : (
        <EmptyState
          image={<Mascot pose="connect" size={140} />}
          title={tr('연결한 폰이 없어요', 'No phones connected')}
          description={tr(
            `‘폰 연결’을 누르면 폰에 ${appName}을 설치하는 방법부터 알려 드립니다.`,
            `Choose Connect phone, and we’ll start with how to install ${appName} on your phone.`,
          )}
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
          {tr('폰 연결', 'Connect phone')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={tr('폰 연결', 'Connect phone')}
        closeLabel={tr('닫기', 'Close')}
        {...guard}
      >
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
  if (online) return tr('지금 접속해 있어요', 'Online now');
  return lastSeenAt === null
    ? tr(`${dateFormat.format(pairedAt)}에 연결`, `Connected ${dateFormat.format(pairedAt)}`)
    : tr(
        `${dateFormat.format(lastSeenAt)}에 마지막 접속`,
        `Last online ${dateFormat.format(lastSeenAt)}`,
      );
}

function DeviceRow({ device }: { device: Device }) {
  const revoke = useAction(() => unwrap(desktop.revokeDevice({ id: device.id })));
  return (
    <DeviceTile
      kind="phone"
      name={device.name}
      status={device.online ? 'connected' : 'disconnected'}
      statusLabel={device.online ? tr('접속 중', 'Online') : tr('접속 안 함', 'Offline')}
      lastSeen={lastSeenText(device)}
      action={
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="secondary" size="sm" loading={revoke.pending}>
              {tr('해제', 'Disconnect')}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent
            title={tr(`'${device.name}'의 연결을 해제할까요?`, `Disconnect “${device.name}”?`)}
            description={tr(
              '이 폰은 바로 끊기고, 폰에 저장된 대화도 지워집니다. 다시 쓰려면 새로 연결해야 합니다.',
              'This phone is disconnected right away, and the chats saved on it are deleted. To use it again, you’ll need to connect it again.',
            )}
            cancelLabel={tr('취소', 'Cancel')}
            actionLabel={tr('해제', 'Disconnect')}
            tone="danger"
            onAction={revoke.run}
          />
        </AlertDialog>
      }
    />
  );
}
