import { isActiveStatus } from '@tethercat/chat';
import type { ClientState } from '@tethercat/client';
import { tr } from '@tethercat/protocol';
import type { PcState } from '@tethercat/ui';
import { useSyncExternalStore } from 'react';
import { summarizeConnection, useOnline } from '../connection/index.js';
import type { Pc } from './pc.js';

export interface PcStatus {
  state: PcState;
  /** 목록의 한 줄에 들어가는 짧은 상태입니다. */
  text: string;
  /** 승인이나 답을 기다리는 일의 수입니다. */
  waiting: number;
}

export function summarizePc(client: ClientState, phoneOnline: boolean): PcStatus {
  const { status } = summarizeConnection(client, phoneOnline);
  const waiting = countWaiting(client);
  if (status === 'failed') {
    const isOld = client.connection.error?.code === 'VERSION_MISMATCH';
    return {
      state: 'attention',
      text: isOld ? tr('업데이트 필요', 'Update needed') : tr('연결할 수 없음', 'Can’t connect'),
      waiting,
    };
  }
  if (status === 'online') {
    const active = client.snapshot?.rooms.filter((room) => isActiveStatus(room.status)).length ?? 0;
    return {
      state: 'online',
      text: active > 0 ? tr(`작업 중 ${active}`, `${active} running`) : tr('연결됨', 'Connected'),
      waiting,
    };
  }
  if (status === 'connecting')
    return { state: 'connecting', text: tr('연결하는 중', 'Connecting'), waiting };
  const text = phoneOnline
    ? tr('꺼져 있거나 인터넷이 끊김', 'Off or not online')
    : tr('인터넷에 연결되지 않음', 'No internet connection');
  return { state: 'offline', text, waiting };
}

/** PC에 지금 요청할 수 있습니다. PC만 꺼지면 연결은 남고 `pcOnline`이 먼저 바뀝니다. */
export const isPcOnline = ({ synced, pcOnline }: ClientState) => synced && pcOnline !== false;

/** 끊긴 PC의 요청은 이미 끝났을 수 있어 세지 않습니다. */
const countWaiting = (client: ClientState) =>
  isPcOnline(client) ? (client.snapshot?.pendingRequests.length ?? 0) : 0;

export function usePcStatus({ client }: Pc): PcStatus {
  return summarizePc(useSyncExternalStore(client.subscribe, client.getState), useOnline());
}

export function usePcName({ name }: Pc): string {
  return useSyncExternalStore(name.subscribe, name.get);
}

/** 여러 PC에서 확인을 기다리는 일의 합입니다. */
export function useWaitingCount(pcs: readonly Pc[]): number {
  return usePcsValue(pcs, () =>
    pcs.reduce((sum, { client }) => sum + countWaiting(client.getState()), 0),
  );
}

/** 어느 PC에서든 작업이 진행 중인지입니다. */
export function useHasActiveRoom(pcs: readonly Pc[]): boolean {
  return usePcsValue(pcs, () =>
    pcs.some(
      ({ client }) =>
        client.getState().snapshot?.rooms.some((room) => isActiveStatus(room.status)) === true,
    ),
  );
}

function usePcsValue<T extends number | boolean>(pcs: readonly Pc[], read: () => T): T {
  return useSyncExternalStore((listener) => {
    const stops = pcs.map(({ client }) => client.subscribe(listener));
    return () => {
      for (const stop of stops) stop();
    };
  }, read);
}
