import { rmSync } from 'node:fs';
import { pairByQr } from '@tethercat/client';
import { USER_CODE } from '@tethercat/connectors/testing';
import { createMemoryLocalStore } from '@tethercat/client/testing';
import { afterAll, afterEach, beforeAll, beforeEach, expect, inject, it } from 'vitest';
import {
  APPROVAL_LINK,
  installPc,
  type PcInstallation,
  startPc,
  type TestPc,
} from './support/pc.js';
import { openPhone, texts, until } from './support/phone.js';

let installation: PcInstallation;
let pc: TestPc;

beforeAll(async () => {
  installation = await installPc(inject('relayUrl'));
});
afterAll(() => rmSync(installation.root, { recursive: true, force: true }));
beforeEach(async () => {
  pc = await startPc(installation);
});
afterEach(async () => {
  for (const { id } of pc.store.devices.list()) await pc.revoke(id);
  await pc.stop();
});

it('폰에서 연결하고 켠 연동만 쓰며, 발송은 폰에서 승인해야 하고, 토큰은 PC 밖으로 나가지 않습니다', async () => {
  const store = createMemoryLocalStore();
  const { client, synced } = await openPhone(await pairByQr(await pc.createQr(), '내 폰'), store);
  await synced();
  const notes = () => client.getState().snapshot?.connectors.find(({ id }) => id === 'notes');
  expect(notes()).toMatchObject({ name: '메모장', status: 'disconnected' });

  await client.connectConnector('notes');
  await until(() => notes()?.status === 'connected');
  expect(await client.testConnector('notes')).toMatchObject({ ok: true });

  pc.runner.script = async (turn) => {
    const names = turn.request.tools.map(({ name }) => name);
    if (!names.includes('notes_find')) return turn.say('메모장이 보이지 않습니다.');
    const found = await turn.useTool('notes_find', {});
    const posted = await turn.useTool('notes_post', { text: '안녕' });
    await turn.say(`${found.text}, ${posted.isError ? '올리지 못함' : '올림'}`);
  };
  /** 답하기 전에 이미 실행된 발송입니다. 없어야 합니다. */
  const callsBeforeAnswer: unknown[] = [];
  const ask = async (connectorIds: string[], allow: boolean) => {
    const room = client.openNewRoom();
    await client.outbox.add({
      roomId: room.roomId,
      text: '올려 줘',
      delivery: 'next',
      newRoom: { permissionMode: 'ask', connectorIds },
    });
    if (connectorIds.length > 0) {
      const request = () => client.getState().snapshot?.pendingRequests[0];
      await until(() => request() !== undefined);
      callsBeforeAnswer.push(...pc.service.calls.filter(({ name }) => name === 'post'));
      const requestId = request()?.requestId ?? '';
      await client.respondToApproval(requestId, { decision: allow ? 'allow' : 'deny' });
    }
    await until(() => texts(room).length === 2);
    return texts(room)[1];
  };
  expect(await ask([], true)).toBe('메모장이 보이지 않습니다.');
  expect(await ask(['notes'], false)).toBe('회의록, 올리지 못함');
  expect(await ask(['notes'], true)).toBe('회의록, 올림');
  expect(callsBeforeAnswer).toEqual([]);
  expect(pc.service.calls.at(-1)).toEqual({ name: 'post', input: { text: '안녕' } });

  const [secret] = pc.secrets.values.values();
  expect(secret).toContain('access-');
  const everything = JSON.stringify([
    client.getState(),
    await store.readCache(),
    pc.store.settings.get(),
    pc.runner.requests.map(({ tools, connectors, inputs }) => [tools, connectors, inputs]),
  ]);
  expect(everything).not.toMatch(/(access|refresh)-[0-9a-f]{8}/);

  await client.disconnectConnector('notes');
  await until(() => notes()?.status === 'disconnected');
  expect(pc.secrets.values.size).toBe(0);
  expect(pc.service.revoked).toHaveLength(1);
  await client.stop();
});

it('폰에서 claude.ai 승인을 열고 돌아오면 연결되며, 승인 주소는 요청한 폰만 받습니다', async () => {
  const store = createMemoryLocalStore();
  const { client, synced } = await openPhone(await pairByQr(await pc.createQr(), '내 폰'), store);
  await synced();
  const window = await pc.openWindow();
  const docs = () => client.getState().snapshot?.connectors.find(({ id }) => id === 'docs');

  await client.connectConnector('docs', 'claude-ai', 'phone');
  await until(() => docs()?.approval !== undefined);
  expect(docs()?.approval).toEqual({ openOn: 'phone', account: 'so***@example.com' });
  expect(await client.readConnectorLink('docs')).toEqual({ url: APPROVAL_LINK });
  await expect(client.checkConnector('docs')).rejects.toMatchObject({
    appError: { code: 'CONNECTOR_NOT_FOUND_IN_ACCOUNT' },
  });
  const everything = JSON.stringify([
    client.getState(),
    window.getState(),
    await store.readCache(),
    pc.store.settings.get(),
    [...installation.ledger.entries],
  ]);
  expect(everything).not.toContain('claude.ai/customize');
  expect(everything).not.toContain('someone@');

  pc.claudeAccount.isApproved = true;
  await client.checkConnector('docs');
  await until(() => docs()?.status === 'connected');
  expect(docs()?.approval).toBeUndefined();
  await expect(client.readConnectorLink('docs')).rejects.toMatchObject({
    appError: { code: 'REQUEST_EXPIRED' },
  });
  await window.stop();
  await client.stop();
});

it('폰에서 직접 로그인한 답과 코드는 토큰을 받는 데만 쓰고 어디에도 남기지 않습니다', async () => {
  const store = createMemoryLocalStore();
  const { client, synced } = await openPhone(await pairByQr(await pc.createQr(), '내 폰'), store);
  await synced();
  const window = await pc.openWindow();
  const stateOf = (id: string) =>
    client.getState().snapshot?.connectors.find((connector) => connector.id === id);
  const everything = async () =>
    JSON.stringify([
      client.getState(),
      window.getState(),
      await store.readCache(),
      pc.store.settings.get(),
      [...installation.ledger.entries],
    ]);

  await client.connectConnector('notes', 'remote-mcp', 'phone');
  await until(() => stateOf('notes')?.approval !== undefined);
  // 가짜 서비스는 http라서 폰이 여는 주소로 받지 않습니다. PC에서 바로 읽습니다.
  await expect(client.readConnectorLink('notes')).rejects.toBeInstanceOf(Error);
  const { url, state = '' } = pc.connectors.approvalLink('notes');
  const back = (await fetch(url, { redirect: 'manual' })).headers.get('location') ?? '';
  const code = new URL(back).searchParams.get('code') ?? '';
  await expect(
    client.finishConnectorLogin('notes', { state: 'not-started', code }),
  ).rejects.toMatchObject({ appError: { code: 'REQUEST_EXPIRED' } });
  await client.finishConnectorLogin('notes', { state, code });
  await until(() => stateOf('notes')?.status === 'connected');

  await client.connectConnector('repos', 'remote-mcp', 'phone');
  await until(() => stateOf('repos')?.approval !== undefined);
  expect(pc.connectors.approvalLink('repos').code).toBe(USER_CODE);
  const saved = await everything();
  for (const secret of [state, code, USER_CODE]) expect(saved).not.toContain(secret);
  pc.service.deviceAnswer = 'allow';
  await until(() => stateOf('repos')?.status === 'connected');
  await window.stop();
  await client.stop();
});

it('묻지 않던 연동 검색도 등록한 전화번호가 들어 있으면 승인받아야 나갑니다', async () => {
  const { client, synced } = await openPhone(
    await pairByQr(await pc.createQr(), '내 폰'),
    createMemoryLocalStore(),
  );
  await synced();
  await client.saveMyInfo({ phone: '+821012345678' });
  await client.connectConnector('notes');
  await until(
    () =>
      client.getState().snapshot?.connectors.find(({ id }) => id === 'notes')?.status ===
      'connected',
  );
  pc.runner.script = async (turn) => {
    const found = await turn.useTool('notes_find', { text: '010-1234-5678' });
    await turn.say(found.isError ? '찾지 못함' : found.text);
  };
  const room = client.openNewRoom();
  await client.outbox.add({
    roomId: room.roomId,
    text: '찾아 줘',
    delivery: 'next',
    newRoom: { permissionMode: 'ask', connectorIds: ['notes'] },
  });
  const request = () => client.getState().snapshot?.pendingRequests[0];
  await until(() => request() !== undefined);
  expect(request()).toMatchObject({ type: 'approval.requested', risk: 'personal' });
  expect(pc.service.calls.filter(({ name }) => name === 'find')).toEqual([]);
  await client.respondToApproval(request()?.requestId ?? '', { decision: 'deny' });
  await until(() => texts(room).length === 2);
  expect(texts(room)[1]).toBe('찾지 못함');
  expect(pc.service.calls.filter(({ name }) => name === 'find')).toEqual([]);
  await client.stop();
});
