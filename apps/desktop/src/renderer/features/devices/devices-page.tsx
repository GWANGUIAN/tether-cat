import { DeviceMobileIcon } from '@phosphor-icons/react';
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
        연결한 폰에서도 이 PC의 대화를 보고 일을 시킬 수 있습니다.
      </p>
      {devices.length > 0 ? (
        <List variant="card" aria-label="연결한 폰">
          {devices.map((device) => (
            <DeviceRow key={device.id} device={device} />
          ))}
        </List>
      ) : (
        <EmptyState
          image={<Mascot pose="connect" size={140} />}
          title="연결한 폰이 없어요"
          description={`‘폰 연결’을 누르면 폰에 ${appName}을 설치하는 방법부터 알려 드립니다.`}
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
          폰 연결
        </Button>
      </DialogTrigger>
      <DialogContent title="폰 연결" closeLabel="닫기" {...guard}>
        <PhoneSetup pairing={pairing} />
      </DialogContent>
    </Dialog>
  );
}

const dateFormat = new Intl.DateTimeFormat('ko', { dateStyle: 'medium', timeStyle: 'short' });

function lastSeenText({ online, lastSeenAt, pairedAt }: Device): string {
  if (online) return '지금 접속해 있어요';
  return lastSeenAt === null
    ? `${dateFormat.format(pairedAt)}에 연결`
    : `${dateFormat.format(lastSeenAt)}에 마지막 접속`;
}

function DeviceRow({ device }: { device: Device }) {
  const revoke = useAction(() => unwrap(desktop.revokeDevice({ id: device.id })));
  return (
    <DeviceTile
      kind="phone"
      name={device.name}
      status={device.online ? 'connected' : 'disconnected'}
      statusLabel={device.online ? '접속 중' : '접속 안 함'}
      lastSeen={lastSeenText(device)}
      action={
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="secondary" size="sm" loading={revoke.pending}>
              해제
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent
            title={`'${device.name}'의 연결을 해제할까요?`}
            description="이 폰은 바로 끊기고, 폰에 저장된 대화도 지워집니다. 다시 쓰려면 새로 연결해야 합니다."
            cancelLabel="취소"
            actionLabel="해제"
            tone="danger"
            onAction={revoke.run}
          />
        </AlertDialog>
      }
    />
  );
}
