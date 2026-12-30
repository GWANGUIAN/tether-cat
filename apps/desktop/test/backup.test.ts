import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { createDeviceIdentity } from '@tethercat/link';
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { readEncrypted, writeEncrypted } from '../src/main/backup/encrypted-file.js';
import { unpackFiles } from '../src/main/backup/file-bundle.js';
import { finishRestore } from '../src/main/backup/restore-backup.js';
import { RELAY_URL, useTestApp } from './test-app.js';

// 암호를 추측하기 어렵게 키를 일부러 느리게 만듭니다. 느린 CI에서는 한 번에 1초가 넘기도 합니다.
vi.setConfig({ testTimeout: 30_000 });

const { inRoot, restart, startWithPhone, stop } = useTestApp();
const password = '고양이 암호 1234';
const phone = createDeviceIdentity('내 폰');

/** 백업해야 하는 것과 하면 안 되는 것을 모두 담은 PC입니다. */
async function startFilled() {
  const { app, link, execute } = await startWithPhone();
  await link.register({
    deviceId: phone.deviceId,
    name: phone.name,
    linkPublicKey: phone.linkKeys.publicKey,
    signingPublicKey: phone.signingKeys.publicKey,
  });
  await execute({
    id: randomUUID(),
    type: 'my_info.save',
    values: { name: '홍길동비밀', birthDate: '1990-01-02', phone: '010-9876-5432' },
  });
  await app.invoke('renamePc', { name: '백업한 PC의 이름' });
  app.store.settings.update({
    customConnectors: [
      {
        id: 'custom-1',
        name: '내 도구',
        target: { kind: 'remote', url: 'https://mcp.example.com/?token=tok-secret-1' },
      },
    ],
  });
  const { id: roomId } = app.rooms.create({ permissionMode: 'ask', connectorIds: [] });
  await app.rooms.send({
    roomId,
    text: '여권 갱신 알아봐 줘',
    clientMessageId: randomUUID(),
    delivery: 'next',
  });
  await vi.waitFor(() => expect(app.store.rooms.get(roomId)?.status).toBe('done'));
  const folder = join(app.dataDir, 'rooms', roomId);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, '메모.txt'), '전용 폴더의 메모');
  const outside = inRoot('outside');
  mkdirSync(outside);
  writeFileSync(join(outside, 'private.txt'), '폴더 밖의 파일');
  symlinkSync(outside, join(folder, 'link'), 'junction');
  // 조각 하나보다 큰 파일도 그대로여야 합니다.
  const image = new Uint8Array(2_500_000).map((_, index) => index % 251);
  const blobId = await app.blobs.addImage(image);
  const template = { id: randomUUID(), name: '날씨', text: '{도시} 날씨', connectorIds: [] };
  await execute({ id: randomUUID(), type: 'template.save', template });
  await execute({
    id: randomUUID(),
    type: 'schedule.save',
    schedule: {
      id: randomUUID(),
      name: '아침 일정',
      prompt: '일정 알려 줘',
      timing: { kind: 'daily', time: 480 },
      timeZone: 'Asia/Seoul',
      connectorIds: [],
      permissionMode: 'ask',
      missed: 'run_late',
    },
  });
  expect(await app.invoke('createBackup', { password })).toEqual({
    ok: true,
    value: { saved: true, skipped: 0 },
  });
  return { app, roomId, blobId, image, template };
}

async function decrypt(file: string): Promise<string> {
  const parts: Buffer[] = [];
  for await (const part of readEncrypted(file, password)) parts.push(part);
  return Buffer.concat(parts).toString('latin1');
}

/** 확인 창에 처음에는 거절하고 두 번째에 허락하는 가짜 앱에서 되돌립니다. */
async function restore(app: Awaited<ReturnType<typeof restart>>) {
  expect(await app.invoke('restoreBackup', { password })).toEqual({
    ok: true,
    value: { restarting: false },
  });
  expect(readdirSync(app.dataDir)).not.toContain('restore');
  expect(app.windowCalls).toEqual([]);
  expect(await app.invoke('restoreBackup', { password })).toEqual({
    ok: true,
    value: { restarting: true },
  });
  expect(app.windowCalls).toEqual(['restart']);
}

it('백업을 풀어도 로그인 값, 기기 키, 내 정보, 연동 주소가 없습니다', async () => {
  const { app } = await startFilled();
  const plain = await decrypt(app.backupFile);
  // 검사가 실제 내용을 보고 있는지 먼저 확인합니다.
  for (const kept of ['여권 갱신 알아봐 줘', '전용 폴더의 메모', '아침 일정', '{도시} 날씨']) {
    expect(plain).toContain(Buffer.from(kept).toString('latin1'));
  }
  const [identity] = app.registered;
  if (!identity) throw new Error('등록하지 않았습니다.');
  const keys = [identity, phone].flatMap(({ linkKeys, signingKeys }) =>
    [linkKeys, signingKeys].flatMap(({ secretKey, publicKey }) => [secretKey, publicKey]),
  );
  const forbidden = [
    '홍길동비밀',
    '010-9876-5432',
    'tok-secret-1',
    '백업한 PC의 이름',
    RELAY_URL,
    phone.deviceId,
    identity.deviceId,
    '폴더 밖의 파일',
  ].map((text) => Buffer.from(text).toString('latin1'));
  for (const key of keys) {
    forbidden.push(
      ...(['latin1', 'hex', 'base64'] as const).map((e) => Buffer.from(key).toString(e)),
    );
  }
  expect(forbidden.filter((value) => plain.includes(value))).toEqual([]);
  // 저장한 파일은 암호 없이는 읽을 수 없습니다.
  expect(readFileSync(app.backupFile).toString('latin1')).not.toContain(
    Buffer.from('여권 갱신').toString('latin1'),
  );
  // 암호와 만드는 동안 쓴 사본을 남기지 않습니다.
  expect(readdirSync(app.dataDir).filter((name) => name.startsWith('backup-'))).toEqual([]);
  const log = readFileSync(join(app.dataDir, 'logs', 'desktop.log'), 'utf8');
  expect(log).toContain('backup.created');
  expect(log).not.toContain(password);
});

it('새 데이터 폴더에 되돌리면 대화와 파일이 그대로이고 예약은 꺼져 있습니다', async () => {
  const { app, roomId, blobId, image, template } = await startFilled();
  const events = app.store.rooms.eventsAfter(roomId, 0, 1000);

  const other = await restart({ data: 'other' });
  expect(other.store.rooms.list()).toEqual([]);
  await other.invoke('renamePc', { name: '새 PC' });
  await restore(other);
  const restored = await restart({ data: 'other' });
  // 두 PC가 같은 이름이면 폰에서 구분할 수 없습니다.
  expect((await restored.state()).app.pcName).toBe('새 PC');
  expect(restored.store.rooms.eventsAfter(roomId, 0, 1000)).toEqual(events);
  expect(restored.store.rooms.get(roomId)).not.toHaveProperty('sessionId');
  expect(restored.store.rooms.search('여권', 10)).toHaveLength(2);
  expect(Buffer.from(await restored.blobs.readAll(blobId)).equals(Buffer.from(image))).toBe(true);
  const memo = join(restored.dataDir, 'rooms', roomId, '메모.txt');
  expect(readFileSync(memo, 'utf8')).toBe('전용 폴더의 메모');
  expect(restored.store.templates.list()).toEqual([template]);
  const [schedule] = restored.store.schedules.list();
  expect(schedule).toMatchObject({ name: '아침 일정', enabled: false });
  expect(schedule).not.toHaveProperty('nextRunAt');
  expect(await restored.myInfo.read()).toMatchObject({ values: {} });
  expect((await restored.state()).restoreNotice).toBe(true);
  await restored.invoke('dismissRestoreNotice');
  expect((await restored.state()).restoreNotice).toBe(false);

  // 되돌린 대화를 이어 갈 수 있습니다.
  await restored.rooms.send({
    roomId,
    text: '이어서',
    clientMessageId: randomUUID(),
    delivery: 'next',
  });
  await vi.waitFor(() => expect(restored.store.rooms.get(roomId)?.status).toBe('done'));
});

it('같은 PC에 되돌리면 지금 데이터를 옮겨 두고, 폰만 다시 연결하게 합니다', async () => {
  const { app, roomId } = await startFilled();
  const later = app.rooms.create({ permissionMode: 'ask', connectorIds: [] });
  await restore(app);
  const next = await restart();
  expect(next.store.rooms.get(later.id)).toBeUndefined();
  expect(next.store.rooms.get(roomId)).toBeDefined();
  // 기기 키와 중계 서버는 그대로라 PC를 다시 등록하지 않아도 됩니다.
  expect((await next.state()).relay).toMatchObject({ status: 'connected', url: RELAY_URL });
  expect((await next.state()).devices).toEqual([]);
  await vi.waitFor(() => expect(next.relayCalls).toContain(`revoke ${phone.deviceId}`));
  expect(next.store.settings.get().customConnectors).toHaveLength(1);
  const [kept = ''] = readdirSync(join(next.dataDir, 'backups'));
  expect(kept).toMatch(/^before-restore-/);
  expect(readdirSync(join(next.dataDir, 'backups', kept))).toEqual(
    expect.arrayContaining(['tethercat.db', 'blobs', 'rooms']),
  );
  expect(existsSync(join(next.dataDir, 'restore'))).toBe(false);
});

it('바꾸는 도중에 꺼져도 다시 켜면 이어서 끝냅니다', async () => {
  const { app, roomId } = await startFilled();
  await restore(app);
  await stop();
  // DB만 바꾼 뒤 꺼진 상태를 만듭니다.
  const { keepIn } = z
    .object({ keepIn: z.string() })
    .parse(JSON.parse(readFileSync(join(app.dataDir, 'restore/ready.json'), 'utf8')));
  const kept = join(app.dataDir, 'backups', keepIn);
  mkdirSync(kept, { recursive: true });
  renameSync(join(app.dataDir, 'tethercat.db'), join(kept, 'tethercat.db'));
  renameSync(join(app.dataDir, 'restore', 'tethercat.db'), join(app.dataDir, 'tethercat.db'));
  const next = await restart();
  expect(next.store.rooms.get(roomId)).toBeDefined();
  expect(readdirSync(kept).toSorted()).toEqual(['blobs', 'rooms', 'tethercat.db']);
  expect(existsSync(join(app.dataDir, 'restore'))).toBe(false);
});

it('틀린 암호, 손상된 파일, 다른 파일은 거부하고 지금 데이터를 건드리지 않습니다', async () => {
  const { app, roomId } = await startFilled();
  const original = readFileSync(app.backupFile);
  const attempt = async (data: Buffer, secret = password) => {
    writeFileSync(app.backupFile, data);
    const result = await app.invoke('restoreBackup', { password: secret });
    expect(existsSync(join(app.dataDir, 'restore'))).toBe(false);
    return result.ok ? '되돌림' : result.error.message;
  };
  expect(await attempt(original, '다른 암호 1234')).toContain('백업을 열지 못했습니다');
  const changed = Buffer.from(original);
  changed[1_500_000] = (changed[1_500_000] ?? 0) ^ 1;
  expect(await attempt(changed)).toContain('백업을 열지 못했습니다');
  // 조각의 경계에서 자르거나 순서를 바꾼 파일도 알아챕니다.
  const header = 24;
  const chunk = 1024 * 1024 + 16;
  expect(await attempt(original.subarray(0, header + chunk))).toContain('백업을 열지 못했습니다');
  const swapped = Buffer.concat([
    original.subarray(0, header),
    original.subarray(header + chunk, header + 2 * chunk),
    original.subarray(header, header + chunk),
    original.subarray(header + 2 * chunk),
  ]);
  expect(await attempt(swapped)).toContain('백업을 열지 못했습니다');
  expect(await attempt(Buffer.from('그냥 글'))).toContain('백업 파일이 아닙니다');
  expect(app.confirmed).toEqual([]);
  expect(app.store.rooms.get(roomId)).toBeDefined();
});

it('짧은 암호로는 백업하지 않습니다', async () => {
  const app = await restart();
  expect(await app.invoke('createBackup', { password: '1234567' })).toMatchObject({ ok: false });
  expect(existsSync(app.backupFile)).toBe(false);
});

it.each([
  '../밖.txt',
  'rooms/../../밖.txt',
  'C:/밖.txt',
  'rooms/a:b',
  'rooms\\..\\밖.txt',
  'secrets/a',
])('백업 안의 경로 %s에는 파일을 만들지 않습니다', async (path) => {
  const file = inRoot('bad.tcbackup');
  const header = Buffer.from(JSON.stringify({ path, size: 1 }));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(header.length);
  await writeEncrypted(
    file,
    password,
    (async function* () {
      yield Buffer.concat([length, header, Buffer.from('a')]);
    })(),
  );
  const target = inRoot('target');
  await expect(
    unpackFiles(readEncrypted(file, password), target, (name) => name.startsWith('rooms/')),
  ).rejects.toThrow('백업을 열지 못했습니다');
  expect(existsSync(target)).toBe(false);
});

it('확인하기 전에 꺼진 복원은 버리고 지금 데이터를 씁니다', () => {
  const root = inRoot('data');
  mkdirSync(join(root, 'restore', 'rooms'), { recursive: true });
  const paths = {
    root,
    database: join(root, 'tethercat.db'),
    backups: join(root, 'backups'),
    blobs: join(root, 'blobs'),
    rooms: join(root, 'rooms'),
  };
  expect(finishRestore(paths)).toBe(false);
  expect(readdirSync(root)).toEqual([]);
});
