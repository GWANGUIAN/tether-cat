import {
  type ConnectTransport,
  PhoneLink,
  type PhoneLinkOptions,
  readPushSupport,
  RelayClient,
  UpdateClient,
} from '@tethercat/link';
import type { PushSupport, PushTarget } from '@tethercat/protocol/relay';
import type { PairingRecord } from '../pairing/pairing-record.js';

export type LinkEvents = Omit<
  PhoneLinkOptions,
  'identity' | 'pc' | 'connect' | 'clock' | 'random'
> & {
  /** 중계 서버가 알려 준 PC의 접속 상태입니다. */
  onPcPresence: (online: boolean) => void;
};

export type ClientLink = Pick<
  PhoneLink,
  'start' | 'stop' | 'reconnectNow' | 'request' | 'readBlobChunk'
> & {
  /** 중계 서버를 거치는 폰에만 있습니다. */
  relay?: RelayFeatures;
};

export interface RelayFeatures {
  /** 중계 서버가 보낼 수 있는 푸시입니다. */
  readPushSupport: () => Promise<PushSupport>;
  /** 이 폰의 푸시를 받을 주소를 중계 서버에 등록하거나, 없으면 지웁니다. */
  setPushTarget: (target: PushTarget | undefined) => Promise<void>;
  /** 앱의 새 버전입니다. PC와 연결되지 않아도 쓸 수 있습니다. */
  updates: Pick<UpdateClient, 'readRelease' | 'downloadRequest'>;
}

/** 중계 서버를 거쳐 PC에 접속하는 연결을 만듭니다. */
export function openPhoneLink(
  { relayUrl, identity, pc }: PairingRecord,
  { onPcPresence, ...events }: LinkEvents,
): ClientLink {
  /** 접속한 직후의 첫 알림은 현재 상태일 뿐이라, PC가 다시 접속했다는 뜻이 아닙니다. */
  let isFirstPresence = true;
  const relay = new RelayClient({
    relayUrl,
    pcDeviceId: pc.deviceId,
    identity,
    onPresence: (_, online) => {
      const isFirst = isFirstPresence;
      // `reconnectNow`가 새 연결을 열며 다시 `true`로 바꾸므로 먼저 적어 둡니다.
      isFirstPresence = false;
      onPcPresence(online);
      if (online && !isFirst) link.reconnectNow();
    },
  });
  const connect: ConnectTransport = (handlers) => {
    isFirstPresence = true;
    return relay.connect(handlers);
  };
  const link = new PhoneLink({ ...events, identity, pc, connect });
  return {
    start: () => link.start(),
    stop: () => link.stop(),
    reconnectNow: () => link.reconnectNow(),
    request: (request, schema) => link.request(request, schema),
    readBlobChunk: (blobId, offset) => link.readBlobChunk(blobId, offset),
    relay: {
      readPushSupport: () => readPushSupport(relayUrl),
      setPushTarget: (target) => relay.setPushTarget(target),
      updates: new UpdateClient({ relayUrl, pcDeviceId: pc.deviceId, identity }),
    },
  };
}
