import { EventEmitter, once } from 'node:events';
import {
  createDeviceIdentity,
  createId,
  type ExecutableRequest,
  findPcByCode,
  type PairedPc,
  type PairedPhone,
  pairWithCode,
  pairWithQr,
  parsePairingQr,
  PcLink,
  PhoneLink,
  registerPc,
  RelayClient,
} from '@tethercat/link';
import { MemoryRequestLedger } from '@tethercat/link/testing';
import { z } from 'zod';

export interface ScenarioOptions {
  relayUrl: string;
  registrationKey: string;
}

/** 실제 `link`를 쓰는 PC입니다. 받은 메시지를 그대로 돌려줍니다. */
export async function startPc({ relayUrl, registrationKey }: ScenarioOptions) {
  const identity = createDeviceIdentity('시험 PC');
  await registerPc(relayUrl, registrationKey, identity);
  const phones = new Map<string, PairedPhone>();
  const received: string[] = [];
  const client = new RelayClient({ relayUrl, pcDeviceId: identity.deviceId, identity });
  const relayChanges = new EventEmitter();
  const connected = once(relayChanges, 'connected');
  const link = new PcLink({
    identity,
    connect: client.connect,
    ledger: new MemoryRequestLedger(),
    handler: {
      execute: async (request: ExecutableRequest) => {
        if (request.type !== 'message.send') return null;
        received.push(request.text);
        return { echo: request.text };
      },
      snapshot: async () => ({
        rooms: [],
        workspaces: [],
        connectors: [],
        pendingRequests: [],
        templates: [],
        schedules: [],
        pc: { name: identity.name, claude: 'ready', browser: 'ready' },
      }),
      currentAnswers: () => [],
      eventsAfter: async () => [],
      readBlob: async () => {
        throw new Error('쓰지 않습니다.');
      },
    },
    findPhone: (id) => phones.get(id),
    register: async (phone) => {
      await client.registerPhone(phone);
      phones.set(phone.deviceId, phone);
    },
    confirmDigits: async () => true,
    onPhoneChange: () => {},
    onRelayChange: (state) => {
      if (state.connected) relayChanges.emit('connected');
    },
    log: () => {},
  });
  link.start();
  await connected;
  return {
    identity,
    client,
    link,
    received,
    /** 시험이 끝나면 중계 서버에 남은 등록 정보를 지웁니다. */
    unregister: async () => {
      await client.revokeDevice(identity.deviceId);
      link.stop();
    },
  };
}

export type ScenarioPc = Awaited<ReturnType<typeof startPc>>;

export async function pairPhone(relayUrl: string, pc: ScenarioPc, method: 'qr' | 'code') {
  const identity = createDeviceIdentity('시험 폰');
  const connectTo = (pcDeviceId: string) =>
    new RelayClient({ relayUrl, pcDeviceId, identity }).connect;
  let paired: PairedPc;
  if (method === 'qr') {
    await pc.client.openPairing();
    const qr = parsePairingQr(pc.link.pairing.createQr(relayUrl).text);
    if (!qr) throw new Error('QR을 읽지 못했습니다.');
    paired = await pairWithQr({ identity, qr, connect: connectTo(qr.pcDeviceId) });
  } else {
    const { code } = pc.link.pairing.createCode();
    await pc.client.openPairing(code);
    const pcDeviceId = await findPcByCode(relayUrl, code);
    paired = await pairWithCode({
      identity,
      code,
      pcDeviceId,
      connect: connectTo(pcDeviceId),
      confirmDigits: async () => true,
    });
  }
  await pc.client.closePairing();
  return { identity, pc: paired };
}

export type ScenarioPhone = Awaited<ReturnType<typeof pairPhone>>;

/** 등록된 폰으로 접속합니다. */
export function openPhone(relayUrl: string, { identity, pc }: ScenarioPhone) {
  const client = new RelayClient({ relayUrl, pcDeviceId: pc.deviceId, identity });
  const link = new PhoneLink({
    identity,
    pc,
    connect: client.connect,
    cursors: {},
    onStateChange: () => {},
    onSnapshot: () => {},
    onEvent: () => {},
    onEphemeral: () => {},
    onRoomStart: () => {},
    log: () => {},
  });
  link.start();
  return {
    link,
    /** 메시지를 보내고 PC가 그대로 돌려준 값을 받습니다. */
    echo: async (text: string): Promise<string> => {
      const result = await link.request(
        {
          id: createId(),
          type: 'message.send',
          roomId: createId(),
          text,
          attachments: [],
          delivery: 'next',
        },
        z.object({ echo: z.string() }),
      );
      return result.echo;
    },
  };
}
