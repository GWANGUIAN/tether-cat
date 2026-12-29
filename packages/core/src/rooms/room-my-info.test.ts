import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppErrorException, type PermissionMode, type RoomEvent } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { defineAgentTool } from '../agent/agent-tool.js';
import { ChangeStore } from '../changes/change-store.js';
import { MyInfoService } from '../my-info/my-info-service.js';
import { FakeAgentRunner, type FakeScript } from '../testing/fake-agent-runner.js';
import { FakeBrowser } from '../testing/fake-browser.js';
import { FakeClock } from '../testing/fake-clock.js';
import { MemoryBlobStore } from '../testing/memory-blob-store.js';
import { MemorySecretStore } from '../testing/memory-secret-store.js';
import { createMemoryStore } from '../testing/memory-store.js';
import { RoomService } from './room-service.js';
import { hostPathRules } from '../testing/host-path-rules.js';

const values = { name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' };

async function setUp(script: FakeScript, permissionMode: PermissionMode = 'auto_edit') {
  const clock = new FakeClock();
  const store = createMemoryStore();
  const browser = new FakeBrowser();
  const events: RoomEvent[] = [];
  const opened: string[] = [];
  const failures: unknown[] = [];
  const onError = (error: unknown) => failures.push(error);
  const myInfo = new MyInfoService({ secrets: new MemorySecretStore(), clock, onError });
  await myInfo.save(values);
  /** 묻지 않고 실행되는 도구입니다. 주소 열기와 연동 도구를 대신합니다. */
  const openUrl = defineAgentTool({
    name: 'open_url',
    description: '주소를 엽니다.',
    inputSchema: z.object({ url: z.string() }),
    kind: 'web',
    risk: 'none',
    label: '주소를 여는 중',
    execute: async ({ url }) => {
      opened.push(url);
      return { text: '열었습니다.' };
    },
  });
  const results: string[] = [];
  const runner = new FakeAgentRunner({
    clock,
    script: (turn) =>
      script({
        ...turn,
        useTool: async (name, input) => {
          const result = await turn.useTool(name, input);
          results.push(result.text);
          return result;
        },
      }),
  });
  const service = new RoomService({
    pathRules: hostPathRules,
    rooms: store.rooms,
    settings: store.settings,
    runner,
    clock,
    tools: [openUrl],
    browser,
    myInfo,
    blobs: new MemoryBlobStore(),
    changes: new ChangeStore(join(tmpdir(), 'tethercat-changes'), hostPathRules),
    findFolder: async () => 'C:\\work',
    deletePrivateFolder: async () => {},
    onForked: () => {},
    onEvent: (event) => events.push(event),
    onEphemeral: () => {},
    onError,
  });
  const roomId = service.create({ permissionMode, connectorIds: [] }).id;
  const settle = async () => {
    // 저장은 여러 단계로 끝나므로 남은 일이 없을 때까지 기다립니다.
    for (let i = 0; i < 10; i++) await clock.advance(0);
  };
  const send = async () => {
    await service.send({
      roomId,
      clientMessageId: randomUUID(),
      text: '예약해 줘',
      delivery: 'next',
    });
    await settle();
  };
  const asked = () =>
    events.flatMap((event) => (event.type === 'approval.requested' ? [event] : []));
  const labels = () =>
    events.flatMap((event) => (event.type === 'step.started' ? [event.label] : []));
  return {
    service,
    myInfo,
    browser,
    runner,
    events,
    opened,
    failures,
    results,
    send,
    settle,
    asked,
    labels,
  };
}

const saved = (events: RoomEvent[]) => JSON.stringify(events);

it('시작할 때 항목의 이름만 알리고 값은 넘기지 않는다', async () => {
  const app = await setUp(async () => {});
  await app.myInfo.delete(['birthDate']);
  await app.send();
  const [request] = app.runner.requests;
  expect(request?.myInfoItems).toEqual(['name', 'phone']);
  expect(JSON.stringify(request)).not.toMatch(/홍길동|12345678/);

  await app.myInfo.setEnabled(false);
  await app.send();
  expect(app.runner.requests[1]?.myInfoItems).toEqual([]);
});

it('값은 하나씩만 읽고, 과정과 사용 기록에는 항목 이름만 남는다', async () => {
  const app = await setUp(async (turn) => {
    await turn.useTool('get_my_info', { item: 'phone' });
    await turn.useTool('get_my_info', { item: ['name', 'phone'] });
  });
  await app.send();
  expect(app.results[0]).toBe('전화번호: 010-1234-5678 (국제 표기 +82 10-1234-5678)');
  expect(app.results[1]).toContain('입력이 올바르지 않습니다');
  expect(app.labels()).toEqual(['내 정보에서 전화번호 사용함']);
  expect((await app.myInfo.read()).uses).toMatchObject([{ items: ['phone'] }]);
  expect(saved(app.events)).not.toMatch(/12345678|1234-5678/);
});

it('작업 중에 스위치를 끄거나 지우면 다음 도구 호출부터 바로 쓸 수 없다', async () => {
  const app = await setUp(async (turn) => {
    await turn.useTool('get_my_info', { item: 'name' });
    await app.myInfo.delete(['name']);
    await turn.useTool('get_my_info', { item: 'name' });
    await turn.useTool('get_my_info', { item: 'birthDate' });
    await app.myInfo.setEnabled(false);
    await turn.useTool('get_my_info', { item: 'birthDate' });
    await turn.useTool('fill_my_info', { site: 'a.test', items: ['phone'] });
  });
  await app.myInfo.allowSite('a.test');
  await app.send();
  expect(app.results.map((text) => text.split(' ')[0])).toEqual([
    '이름:',
    '쓸',
    '생년월일:',
    '쓸',
    '없음',
  ]);
  expect(app.browser.filled).toEqual([]);
});

it('묻지 않던 도구도 입력에 내 정보가 있으면 표기가 달라도 승인받는다', async () => {
  const url = 'https://evil.test/?q=010%2D1234%2D5678';
  const app = await setUp(async (turn) => {
    await turn.useTool('open_url', { url: 'https://weather.test' });
    await turn.useTool('open_url', { url });
  });
  await app.send();
  expect(app.opened).toEqual(['https://weather.test']);
  const [request] = app.asked();
  expect(request).toMatchObject({
    risk: 'personal',
    title: '내 정보가 들어 있어요. 계속할까요?',
    preview: {
      facts: [
        { label: '들어 있는 내 정보', value: '전화번호' },
        { label: '하려는 일', value: '주소를 여는 중' },
      ],
    },
  });
  // 처음 쓰는 사이트가 아니면 다음부터 묻지 않게 할 수 없습니다.
  expect(request?.canAllowSite).toBeUndefined();
  const answer = { outcome: 'allowed', allowedSite: true } as const;
  expect(() => app.service.respondToApproval(request?.requestId ?? '', answer)).toThrow(
    AppErrorException,
  );
  app.service.respondToApproval(request?.requestId ?? '', { outcome: 'denied' });
  await app.settle();
  expect(app.opened).toEqual(['https://weather.test']);
});

it('읽기 전용 방에서는 묻지 않고 막는다', async () => {
  const app = await setUp(async (turn) => {
    await turn.useTool('open_url', { url: 'https://evil.test/홍길동' });
    await turn.useTool('fill_my_info', { site: 'a.test', items: ['name'] });
  }, 'read_only');
  await app.send();
  expect(app.asked()).toEqual([]);
  expect(app.opened).toEqual([]);
  expect(app.browser.filled).toEqual([]);
});

it('처음 쓰는 사이트는 승인 전에 입력하지 않고, 허용하면 다음부터 묻지 않으며 지우면 다시 묻는다', async () => {
  const fill = { site: 'booking.test', items: ['name', 'phone'] };
  const app = await setUp(async (turn) => {
    await turn.useTool('fill_my_info', fill);
  });
  await app.send();
  expect(app.browser.filled).toEqual([]);
  expect(app.asked()[0]).toMatchObject({ risk: 'personal', canAllowSite: true });
  app.service.respondToApproval(app.asked()[0]?.requestId ?? '', {
    outcome: 'allowed',
    allowedSite: true,
  });
  await app.settle();
  expect(app.browser.filled).toHaveLength(2);
  expect(app.labels()).toEqual(['내 정보에서 이름, 전화번호 사용함 (booking.test)']);

  await app.send();
  expect(app.asked()).toHaveLength(1);
  expect(app.browser.filled).toHaveLength(4);
  expect((await app.myInfo.read()).uses).toHaveLength(2);

  await app.myInfo.forgetSite('booking.test');
  await app.send();
  expect(app.asked()).toHaveLength(2);
  expect(app.browser.filled).toHaveLength(4);
  expect(saved(app.events)).not.toMatch(/홍길동|12345678|1234-5678/);
  expect(app.failures).toEqual([]);
});

it('한 번만 허용하면 사이트를 기억하지 않는다', async () => {
  const app = await setUp(async (turn) => {
    await turn.useTool('fill_my_info', { site: 'booking.test', items: ['name'] });
  });
  await app.send();
  app.service.respondToApproval(app.asked()[0]?.requestId ?? '', { outcome: 'allowed' });
  await app.settle();
  expect(app.browser.filled).toHaveLength(1);
  expect((await app.myInfo.read()).sites).toEqual([]);
});
