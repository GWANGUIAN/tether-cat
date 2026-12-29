import type { PcLink, RelayClient, UpdateClient } from '@tethercat/link';

/** 중계 서버와의 연결 하나입니다. 다시 등록하면 새로 만듭니다. */
export interface RelayConnection {
  url: string;
  client: Pick<
    RelayClient,
    'connect' | 'registerPhone' | 'revokeDevice' | 'openPairing' | 'closePairing' | 'requestPush'
  >;
  /** 채팅 연결과 따로 보내는 요청입니다. */
  updates: Pick<UpdateClient, 'readRelease' | 'downloadRequest' | 'createInstallLink'>;
  link: Pick<
    PcLink,
    | 'start'
    | 'stop'
    | 'reconnectNow'
    | 'notifyEvents'
    | 'sendEphemeral'
    | 'sendSnapshot'
    | 'disconnectPhone'
  > & { pairing: Pick<PcLink['pairing'], 'createQr' | 'createCode' | 'cancel'> };
}
