import { createDeviceIdentity, registerPc, signRelease, UpdateClient } from '@tethercat/link';
import { bytesToHex } from '@tethercat/link/device-auth';
import {
  DOWNLOAD_PATH,
  INSTALL_LINK_LIFETIME_MS,
  INSTALL_PATH,
  INSTALLERS_PATH,
  installersResponseSchema,
  PROOF_LIFETIME_MS,
  type Release,
  RELEASE_PATH,
} from '@tethercat/protocol/relay';
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectPair } from './support/connect.ts';
import { REGISTRATION_KEY, SITE_URL, startRelay, type TestRelay } from './support/server.ts';

const { secretKey, publicKey } = createDeviceIdentity('서명 키').signingKeys;
const windowsFile = Buffer.from('windows installer');
const macosFile = Buffer.from('macos disk image');
const androidFile = Buffer.from('android package');
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

const release: Release = {
  version: '1.2.0',
  protocolVersion: '7.0',
  releasedAt: 1,
  notes: '바뀐 점',
  files: {
    windows: { name: 'app.exe', size: windowsFile.length, sha256: sha256(windowsFile) },
    macos: { name: 'app.dmg', size: macosFile.length, sha256: sha256(macosFile) },
    android: { name: 'app.apk', size: androidFile.length, sha256: sha256(androidFile) },
  },
};

let relay: TestRelay;
beforeAll(async () => {
  relay = await startRelay();
});
beforeEach(async () => {
  await relay.setClockOffset(0);
  const signed = JSON.stringify(signRelease(release, secretKey));
  await relay.putFile('releases/1.2.0/app.exe', windowsFile);
  await relay.putFile('releases/1.2.0/app.dmg', macosFile);
  await relay.putFile('releases/1.2.0/app.apk', androidFile);
  await relay.putFile('releases/1.2.0/release.json', signed);
  await relay.putFile('latest.json', signed);
});
afterAll(() => relay.close());

/** 등록한 PC와 폰의 업데이트 요청입니다. */
async function connectDevices() {
  const { pcId, phoneId, request, pcIdentity, phoneIdentity } = await connectPair(relay);
  const common = { relayUrl: relay.relayUrl, pcDeviceId: pcId, publicKey };
  return {
    pcId,
    phoneId,
    request,
    pc: new UpdateClient({ ...common, identity: pcIdentity }),
    phone: new UpdateClient({ ...common, identity: phoneIdentity }),
  };
}

const post = (url: string, body: string) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });

const install = (url: string) =>
  post(relay.httpUrl + INSTALL_PATH, JSON.stringify({ token: new URL(url).hash.slice(1) }));

describe('새 버전 확인과 내려받기', () => {
  it('등록한 PC와 폰이 새 버전을 확인하고 받는다', async () => {
    const { pc, phone } = await connectDevices();
    expect(await pc.readRelease()).toEqual(release);
    expect(await phone.readRelease()).toEqual(release);
    for (const [client, platform, file] of [
      [pc, 'windows', windowsFile],
      [pc, 'macos', macosFile],
      [phone, 'android', androidFile],
    ] as const) {
      const { url, body } = client.downloadRequest(platform, '1.2.0');
      const response = await post(url, body);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-length')).toBe(String(file.length));
      expect(Buffer.from(await response.arrayBuffer())).toEqual(file);
    }
  });

  it('아직 알린 버전이 없으면 비어 있다', async () => {
    const { pc } = await connectDevices();
    await relay.deleteFile('latest.json');
    expect(await pc.readRelease()).toBeUndefined();
  });

  it('올렸지만 알리지 않은 버전은 받을 수 없다', async () => {
    const { pc } = await connectDevices();
    await relay.putFile('releases/1.3.0/app.exe', windowsFile);
    const { url, body } = pc.downloadRequest('windows', '1.3.0');
    expect((await post(url, body)).status).toBe(404);
  });

  it('등록하지 않은 기기와 해제한 폰은 확인하거나 받을 수 없다', async () => {
    const { pcId, phoneId, phone, request } = await connectDevices();
    const stranger = new UpdateClient({
      relayUrl: relay.relayUrl,
      pcDeviceId: pcId,
      identity: createDeviceIdentity('모르는 폰'),
      publicKey,
    });
    await request({ type: 'device.revoke', deviceId: phoneId });
    for (const client of [stranger, phone]) {
      await expect(client.readRelease()).rejects.toMatchObject({
        appError: { code: 'PAIRING_FAILED' },
      });
      const { url, body } = client.downloadRequest('android', '1.2.0');
      expect((await post(url, body)).status).toBe(403);
    }
  });

  it('서명이 없거나 다른 요청에 쓴 서명이면 거부한다', async () => {
    const { pc } = await connectDevices();
    const { url, body } = pc.downloadRequest('windows', '1.2.0');
    expect((await post(url, '{}')).status).toBe(400);
    expect((await fetch(url)).status).toBe(404);
    const changed = body.replace('"platform":"windows"', '"platform":"android"');
    expect((await post(url, changed)).status).toBe(403);
    // 내려받기 서명으로 다른 주소를 부릅니다.
    expect((await post(relay.httpUrl + RELEASE_PATH, body)).status).toBe(403);
  });

  it('오래된 요청은 거부하고, 시계가 틀린 기기는 서버 시각으로 다시 시도한다', async () => {
    const { pc } = await connectDevices();
    const { url, body } = pc.downloadRequest('windows', '1.2.0');
    await relay.setClockOffset(PROOF_LIFETIME_MS + 5000);
    expect((await post(url, body)).status).toBe(401);
    expect(await pc.readRelease()).toEqual(release);
    // 확인할 때 알게 된 시각으로 서명합니다.
    const retried = pc.downloadRequest('windows', '1.2.0');
    expect((await post(retried.url, retried.body)).status).toBe(200);
  });

  it('다른 키로 서명한 버전 정보는 앱이 거부한다', async () => {
    const { pc } = await connectDevices();
    const forged = signRelease(release, createDeviceIdentity('다른 키').signingKeys.secretKey);
    await relay.putFile('latest.json', JSON.stringify(forged));
    await expect(pc.readRelease()).rejects.toMatchObject({
      appError: { code: 'PERMISSION_DENIED' },
    });
  });
});

const getInstaller = (path = '') => fetch(relay.httpUrl + INSTALLERS_PATH + path);

describe('설치 안내 화면의 다운로드', () => {
  it('등록하지 않아도 최신 버전을 확인하고 받는다', async () => {
    const response = await getInstaller();
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(installersResponseSchema.parse(await response.json())).toEqual({
      version: release.version,
      files: release.files,
    });
    for (const [platform, file] of [
      ['windows', windowsFile],
      ['macos', macosFile],
      ['android', androidFile],
    ] as const) {
      const download = await getInstaller(`/${platform}`);
      expect(download.status).toBe(200);
      expect(download.headers.get('content-disposition')).toBe(
        `attachment; filename="${release.files[platform]?.name}"`,
      );
      expect(Buffer.from(await download.arrayBuffer())).toEqual(file);
    }
  });

  it('발표한 버전이 없거나 모르는 주소면 받을 수 없다', async () => {
    expect((await getInstaller('/linux')).status).toBe(404);
    expect((await getInstaller('/windows/1.2.0')).status).toBe(404);
    await relay.deleteFile('latest.json');
    for (const path of ['', '/windows', '/macos', '/android'])
      expect((await getInstaller(path)).status).toBe(404);
  });
});

describe('맥용 파일이 없던 버전', () => {
  it('나머지 파일은 그대로 주고 맥용만 없다고 답한다', async () => {
    const { windows, android } = release.files;
    const signed = signRelease({ ...release, files: { windows, android } }, secretKey);
    await relay.putFile('releases/1.2.0/release.json', JSON.stringify(signed));
    await relay.putFile('latest.json', JSON.stringify(signed));
    const latest = installersResponseSchema.parse(await (await getInstaller()).json());
    expect(latest.files).toEqual({ windows, android });
    expect((await getInstaller('/windows')).status).toBe(200);
    expect((await getInstaller('/macos')).status).toBe(404);
    const { pc } = await connectDevices();
    expect((await pc.readRelease())?.files.macos).toBeUndefined();
    const { url, body } = pc.downloadRequest('macos', '1.2.0');
    expect((await post(url, body)).status).toBe(404);
  });
});

describe('처음 설치하는 링크', () => {
  it('PC가 만든 링크로 APK를 한 번만 받는다', async () => {
    const { pc } = await connectDevices();
    const { url } = await pc.createInstallLink();
    expect(url.startsWith(`${SITE_URL}#`)).toBe(true);
    const response = await install(url);
    expect(response.headers.get('content-type')).toBe('application/vnd.android.package-archive');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(androidFile);
    expect((await install(url)).status).toBe(403);
  });

  it('동시에 두 번 요청해도 한 번만 성공한다', async () => {
    const { pc } = await connectDevices();
    const { url } = await pc.createInstallLink();
    const statuses = (await Promise.all([install(url), install(url)])).map(({ status }) => status);
    expect(statuses.toSorted((a, b) => a - b)).toEqual([200, 403]);
  });

  it('10분이 지났거나, 새 링크를 만들었거나, 링크가 없으면 받을 수 없다', async () => {
    const { pc, pcId } = await connectDevices();
    const first = await pc.createInstallLink();
    const second = await pc.createInstallLink();
    expect((await install(first.url)).status).toBe(403);
    await relay.setClockOffset(INSTALL_LINK_LIFETIME_MS + 1000);
    expect((await install(second.url)).status).toBe(403);
    const guess = `${SITE_URL}#${pcId}.${'A'.repeat(43)}`;
    expect((await install(guess)).status).toBe(403);
    expect((await install(SITE_URL)).status).toBe(400);
    expect((await fetch(relay.httpUrl + INSTALL_PATH)).status).toBe(404);
  });

  it('폰은 링크를 만들 수 없고, 해제한 PC의 링크는 쓸 수 없다', async () => {
    const { pc, phone, pcId, request } = await connectDevices();
    await expect(phone.createInstallLink()).rejects.toMatchObject({
      appError: { code: 'PAIRING_FAILED' },
    });
    const { url } = await pc.createInstallLink();
    await request({ type: 'device.revoke', deviceId: pcId });
    expect((await install(url)).status).toBe(403);
  });

  it('배포한 버전이 없으면 링크를 쓰지 않은 채로 둔다', async () => {
    const { pc } = await connectDevices();
    const { url } = await pc.createInstallLink();
    const latest = JSON.stringify(signRelease(release, secretKey));
    await relay.deleteFile('latest.json');
    expect((await install(url)).status).toBe(404);
    await relay.putFile('latest.json', latest);
    expect((await install(url)).status).toBe(200);
  });

  it('일회용 값과 서명을 저장하거나 기록하지 않는다', async () => {
    const identity = createDeviceIdentity('PC');
    await registerPc(relay.relayUrl, REGISTRATION_KEY, identity);
    const pcDeviceId = identity.deviceId;
    const pc = new UpdateClient({ relayUrl: relay.relayUrl, pcDeviceId, identity, publicKey });
    const { url } = await pc.createInstallLink();
    const secret = new URL(url).hash.slice(1).split('.')[1] ?? '';
    const { body } = pc.downloadRequest('windows', '1.2.0');
    await post(relay.httpUrl + DOWNLOAD_PATH, body);
    expect(secret).toHaveLength(43);
    expect(await relay.storageText(pcDeviceId)).not.toContain(secret);
    await install(url);
    expect(relay.logText()).not.toContain(secret);
    expect(relay.logText()).not.toContain(bytesToHex(identity.signingKeys.secretKey));
  });
});
