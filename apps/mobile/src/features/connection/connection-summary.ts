import type { ClientState } from '@tethercat/client';

export interface ConnectionSummary {
  /** `failed`는 기다려도 저절로 연결되지 않는 상태입니다. */
  status: 'online' | 'connecting' | 'offline' | 'failed';
  text: string;
  /** 사용자에게 알릴 만큼 이어진 끊김입니다. 잠깐 끊겼다 이어질 때는 알리지 않습니다. */
  isNoticeable: boolean;
}

/** 지금 PC와 연결되지 않은 이유를 가장 가까운 원인부터 찾습니다. */
export function summarizeConnection(
  { connection, synced, pcOnline }: Pick<ClientState, 'connection' | 'synced' | 'pcOnline'>,
  phoneOnline: boolean,
): Omit<ConnectionSummary, 'isNoticeable'> {
  if (connection.error) return { status: 'failed', text: connection.error.message };
  if (synced && pcOnline !== false) return { status: 'online', text: 'PC와 연결됨' };
  if (!phoneOnline) return { status: 'offline', text: '인터넷에 연결되지 않았어요' };
  if (pcOnline === false) return { status: 'offline', text: 'PC가 꺼져 있거나 인터넷이 끊겼어요' };
  return { status: 'connecting', text: 'PC와 연결하는 중' };
}
