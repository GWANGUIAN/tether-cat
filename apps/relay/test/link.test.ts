import {
  createDeviceIdentity,
  createId,
  findPcByCode,
  registerPc,
  RelayClient,
} from '@tethercat/link';
import { bytesToHex } from '@tethercat/link/device-auth';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectPc } from './support/connect.ts';
import { openPhone, pairPhone, startPc } from './support/scenario.ts';
import { REGISTRATION_KEY, startRelay, type TestRelay } from './support/server.ts';

let relay: TestRelay;
beforeAll(async () => {
  relay = await startRelay();
});
afterAll(() => relay.close());

const scenario = () => ({ relayUrl: relay.relayUrl, registrationKey: REGISTRATION_KEY });

describe('암호화된 연결', () => {
  it.each(['qr', 'code'] as const)('%s로 연결하고 메시지를 왕복한다', async (method) => {
    const pc = await startPc(scenario());
    const phone = openPhone(relay.relayUrl, await pairPhone(relay.relayUrl, pc, method));
    expect(await phone.echo('안녕')).toBe('안녕');
    expect(pc.received).toEqual(['안녕']);
    phone.link.stop();
    await pc.unregister();
  });

  it('Durable Object가 잠들었다 깨어나도 연결을 유지한다', async () => {
    const pc = await startPc(scenario());
    const phone = openPhone(relay.relayUrl, await pairPhone(relay.relayUrl, pc, 'qr'));
    await phone.echo('잠들기 전');
    relay.harness.clearLogs();
    await relay.harness
      .getWorker()
      .evictDurableObject('Hub', { name: pc.identity.deviceId, webSockets: 'hibernate' });
    expect(await phone.echo('깨어난 뒤')).toBe('깨어난 뒤');
    expect(relay.logText()).toContain('hub.started');
    expect(relay.logText()).not.toContain('device.connected');
    phone.link.stop();
    await pc.unregister();
  });

  it('해제된 폰은 다시 시도하지 않는다', async () => {
    const pc = await startPc(scenario());
    const paired = await pairPhone(relay.relayUrl, pc, 'qr');
    const phone = openPhone(relay.relayUrl, paired);
    await phone.echo('연결됨');
    await pc.client.revokeDevice(paired.identity.deviceId);
    await expect.poll(() => phone.link.state.status, { timeout: 5000 }).toBe('failed');
    await pc.unregister();
  });

  it('저장소와 로그에 평문, 키, 코드가 없다', async () => {
    relay.harness.clearLogs();
    const pc = await startPc(scenario());
    const { code } = pc.link.pairing.createCode();
    await pc.client.openPairing(code);
    await findPcByCode(relay.relayUrl, code);
    const paired = await pairPhone(relay.relayUrl, pc, 'qr');
    const phone = openPhone(relay.relayUrl, paired);
    await phone.echo('plaintext-canary');

    const stored = await relay.storageText(pc.identity.deviceId);
    // 저장된 값을 실제로 읽었는지 확인합니다.
    expect(stored).toContain(bytesToHex(paired.identity.signingKeys.publicKey));
    const logs = relay.logText();
    expect(logs).toContain('device.connected');
    const secrets = [
      'plaintext-canary',
      REGISTRATION_KEY,
      code,
      ...[pc.identity, paired.identity].flatMap(({ linkKeys, signingKeys }) =>
        [linkKeys.secretKey, linkKeys.publicKey, signingKeys.secretKey].map(bytesToHex),
      ),
    ];
    for (const secret of secrets) {
      expect(logs).not.toContain(secret);
      expect(stored).not.toContain(secret);
    }
    expect(logs).not.toContain(bytesToHex(paired.identity.signingKeys.publicKey));
    phone.link.stop();
    await pc.unregister();
  });
});

describe('RelayClient', () => {
  it('접속하지 않았거나 거부된 요청을 오류로 알린다', async () => {
    const { pcId, pc } = await connectPc(relay);
    const client = new RelayClient({
      relayUrl: relay.relayUrl,
      pcDeviceId: pcId,
      identity: pc.identity,
    });
    await expect(client.openPairing()).rejects.toMatchObject({ code: 'DISCONNECTED' });
    const transport = await client.connect({ onFrame: () => {}, onClose: () => {} });
    await expect(client.revokeDevice(createId())).resolves.toBeUndefined();
    transport.close();
    await expect(client.openPairing()).rejects.toMatchObject({ code: 'DISCONNECTED' });
  });

  it('틀린 등록 키와 없는 코드를 사용자에게 보일 오류로 바꾼다', async () => {
    const identity = createDeviceIdentity('PC');
    await expect(registerPc(relay.relayUrl, 'wrong', identity)).rejects.toMatchObject({
      appError: { code: 'INVALID_INPUT' },
    });
    await expect(findPcByCode(relay.relayUrl, '00000000')).rejects.toMatchObject({
      appError: { code: 'PAIRING_FAILED' },
    });
  });
});
