import { rmSync } from 'node:fs';
import { pairByCode, pairByQr } from '@tethercat/client';
import { createDeviceIdentity, pairWithCode, RelayClient } from '@tethercat/link';
import type { ErrorCode } from '@tethercat/protocol';
import { afterAll, afterEach, beforeAll, expect, inject, it } from 'vitest';
import { installPc, type PcInstallation, startPc, type TestPc } from './support/pc.js';

const relayUrl = inject('relayUrl');
let installation: PcInstallation;
let pc: TestPc;
beforeAll(async () => {
  installation = await installPc(relayUrl);
  pc = await startPc(installation);
});
afterEach(async () => {
  for (const { id } of pc.store.devices.list()) await pc.revoke(id);
  pc.clock.skewMs = 0;
});
afterAll(async () => {
  await pc.stop();
  rmSync(installation.root, { recursive: true, force: true });
});

const always = async () => true;
const rejectedAs = (code: ErrorCode) => ({ appError: { code } });

it('한 번 쓴 QR로는 다시 연결할 수 없습니다', async () => {
  const qr = await pc.createQr();
  const { pc: paired } = await pairByQr(qr, '내 폰');
  expect(paired.name).toBe('시험 PC');
  await expect(pairByQr(qr, '다른 폰')).rejects.toMatchObject(rejectedAs('REQUEST_EXPIRED'));
  expect(pc.store.devices.list().map(({ name }) => name)).toEqual(['내 폰']);
});

it('5분이 지난 QR로는 연결할 수 없습니다', async () => {
  const qr = await pc.createQr();
  pc.clock.skewMs = 5 * 60_000;
  await expect(pairByQr(qr, '늦은 폰')).rejects.toMatchObject(rejectedAs('REQUEST_EXPIRED'));
  expect(pc.store.devices.list()).toEqual([]);
});

it('코드로 연결하면 두 화면에 같은 숫자가 나옵니다', async () => {
  const shown: string[] = [];
  const confirm = async (digits: string) => shown.push(digits) > 0;
  pc.screen.confirmDigits = confirm;
  await pairByCode({
    relayUrl,
    code: await pc.createCode(),
    phoneName: '내 폰',
    confirmDigits: ({ digits }) => confirm(digits),
  });
  expect(shown).toHaveLength(2);
  expect(shown[0]).toBe(shown[1]);
  expect(pc.store.devices.list()).toHaveLength(1);
});

it.each(['PC', '폰'])('%s에서 숫자가 다르다고 하면 연결하지 않습니다', async (side) => {
  pc.screen.confirmDigits = async () => side !== 'PC';
  const pairing = pairByCode({
    relayUrl,
    code: await pc.createCode(),
    phoneName: '내 폰',
    confirmDigits: async () => side !== '폰',
  });
  await expect(pairing).rejects.toMatchObject(rejectedAs('PAIRING_FAILED'));
  expect(pc.store.devices.list()).toEqual([]);
});

it('코드를 5번 틀리면 맞는 코드도 쓸 수 없습니다', async () => {
  const code = await pc.createCode();
  const wrong = code.replace(/^./, (first) => (first === '1' ? '2' : '1'));
  // 중계 서버의 코드 조회를 건너뛰고 PC에 바로 접속하는 공격자입니다.
  const attack = (guess: string) => {
    const identity = createDeviceIdentity('공격자');
    const pcDeviceId = pc.identity.deviceId;
    const { connect } = new RelayClient({ relayUrl, pcDeviceId, identity });
    return pairWithCode({ identity, code: guess, pcDeviceId, connect, confirmDigits: always });
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    await expect(attack(wrong)).rejects.toMatchObject(rejectedAs('PAIRING_FAILED'));
  }
  await expect(attack(code)).rejects.toMatchObject(rejectedAs('REQUEST_EXPIRED'));
  expect(pc.store.devices.list()).toEqual([]);
});
