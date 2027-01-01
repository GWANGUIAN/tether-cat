import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PermissionMode, Risk, RoomEvent } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defineAgentTool } from '../agent/agent-tool.js';
import { ChangeStore } from '../changes/change-store.js';
import { MyInfoService } from '../my-info/my-info-service.js';
import type { AllowedBy } from '../approvals/decide-approval.js';
import { FakeAgentRunner, type FakeScript } from '../testing/fake-agent-runner.js';
import { FakeClock } from '../testing/fake-clock.js';
import { hostPathRules } from '../testing/host-path-rules.js';
import { MemoryBlobStore } from '../testing/memory-blob-store.js';
import { MemorySecretStore } from '../testing/memory-secret-store.js';
import { createMemoryStore } from '../testing/memory-store.js';
import type { ApprovalAnswer } from './active-run.js';
import { RoomService } from './room-service.js';

const call = z.object({ risk: z.string(), site: z.string().optional(), text: z.string() });

const onError = (error: unknown) => {
  throw error;
};

/** 도구 하나로 위험도와 사이트를 바꿔 가며 부릅니다. */
async function setUp(permissionMode: PermissionMode, script: FakeScript) {
  const clock = new FakeClock();
  const store = createMemoryStore();
  const events: RoomEvent[] = [];
  const ran: { text: string; by: AllowedBy }[] = [];
  const myInfo = new MyInfoService({ secrets: new MemorySecretStore(), clock, onError });
  await myInfo.save({ name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' });
  const act = defineAgentTool({
    name: 'act',
    description: '시험합니다.',
    inputSchema: call,
    kind: 'browser',
    label: '시험하는 중',
    inspect: async ({ risk, site, text }) => ({
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      risk: risk as Risk,
      title: text,
      preview: () => ({ facts: [] }),
      ...(site !== undefined && { grantTarget: { id: `site ${site}`, label: site } }),
      execute: async (by) => {
        ran.push({ text, by });
        return { text: '했습니다.' };
      },
    }),
  });
  const service = new RoomService({
    pathRules: hostPathRules,
    rooms: store.rooms,
    settings: store.settings,
    runner: new FakeAgentRunner({ clock, script }),
    clock,
    tools: [act],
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
    for (let i = 0; i < 10; i++) await clock.advance(0);
  };
  const asked = () =>
    events.flatMap((event) => (event.type === 'approval.requested' ? [event] : []));
  return {
    service,
    roomId,
    ran,
    events,
    asked,
    send: async () => {
      const message = { roomId, clientMessageId: randomUUID(), text: '해 줘' };
      await service.send({ ...message, delivery: 'next' });
      await settle();
    },
    /** 마지막으로 물은 것에 답합니다. */
    answer: async (answer: ApprovalAnswer) => {
      service.respondToApproval(asked().at(-1)?.requestId ?? '', answer);
      await settle();
    },
  };
}

const sends = (site: string, text: string) => ({ risk: 'send', site, text });

describe('묶음 허용', () => {
  it('같은 작업, 같은 사이트, 같은 종류에만 적용한다', async () => {
    const calls = [
      sends('a.com', '하나'),
      sends('a.com', '둘'),
      sends('b.com', '다른 사이트'),
      { risk: 'publish', site: 'a.com', text: '다른 종류' },
      { risk: 'payment', site: 'a.com', text: '결제' },
      sends('a.com', '셋'),
    ];
    const app = await setUp('auto', async (turn) => {
      for (const input of calls) await turn.useTool('act', input);
    });
    await app.send();
    expect(app.asked()[0]).toMatchObject({ risk: 'send', grant: { label: 'a.com' } });
    await app.answer({ outcome: 'allowed', allowedSimilar: true });
    expect(app.events.findLast((event) => event.type === 'request.resolved')).toMatchObject({
      allowedSimilar: true,
    });
    for (let i = 0; i < 3; i++) await app.answer({ outcome: 'denied' });
    expect(app.asked().map(({ title }) => title)).toEqual([
      '하나',
      '다른 사이트',
      '다른 종류',
      '결제',
    ]);
    expect(app.asked()[3]?.grant).toBeUndefined();
    expect(app.ran).toEqual([
      { text: '하나', by: 'user' },
      { text: '둘', by: 'user' },
      { text: '셋', by: 'user' },
    ]);

    // 다음 작업에서는 처음부터 다시 묻습니다.
    await app.send();
    expect(app.asked().at(-1)?.title).toBe('하나');
    await app.service.stop();
  });

  it('제안하지 않은 묶음 허용은 받지 않는다', async () => {
    const app = await setUp('auto', async (turn) => {
      await turn.useTool('act', { risk: 'payment', site: 'a.com', text: '결제' });
    });
    await app.send();
    const requestId = app.asked()[0]?.requestId ?? '';
    const answer = { outcome: 'allowed', allowedSimilar: true } as const;
    expect(() => app.service.respondToApproval(requestId, answer)).toThrow('INVALID_INPUT');
    expect(app.ran).toEqual([]);
    await app.service.stop();
  });
});

describe('알아서 진행', () => {
  it('평범한 명령과 버튼은 묻지 않고, 묻지 않았다고 도구에 알린다', async () => {
    const app = await setUp('auto', async (turn) => {
      await turn.useTool('act', { risk: 'command', text: 'pnpm test' });
      await turn.useTool('act', { risk: 'interact', site: 'a.com', text: '저장' });
    });
    await app.send();
    expect(app.asked()).toEqual([]);
    expect(app.ran.map(({ by }) => by)).toEqual(['rule', 'rule']);
  });

  it('묻지 않던 일과 묶어 허용한 일도 내 정보가 들어 있으면 매번 묻는다', async () => {
    const app = await setUp('auto', async (turn) => {
      await turn.useTool('act', { risk: 'command', text: 'echo 010-1234-5678' });
      await turn.useTool('act', sends('a.com', '안녕'));
      await turn.useTool('act', sends('a.com', '제 번호는 01012345678'));
    });
    await app.send();
    expect(app.asked()[0]).toMatchObject({ risk: 'personal' });
    await app.answer({ outcome: 'denied' });
    await app.answer({ outcome: 'allowed', allowedSimilar: true });
    const last = app.asked()[2];
    expect(last).toMatchObject({ risk: 'personal' });
    expect(last?.grant ?? last?.canSwitchToAuto).toBeUndefined();
    await app.answer({ outcome: 'denied' });
    expect(app.ran.map(({ text }) => text)).toEqual(['안녕']);
  });

  it('확인 후 실행에서는 바꾸자고 제안하고, 바꾸면 다음 일부터 묻지 않는다', async () => {
    const app = await setUp('ask', async (turn) => {
      await turn.useTool('act', { risk: 'command', text: 'ls' });
      await turn.useTool('act', { risk: 'command', text: 'pwd' });
    });
    await app.send();
    expect(app.asked()[0]).toMatchObject({ canSwitchToAuto: true });
    app.service.update(app.roomId, { permissionMode: 'auto' });
    await app.answer({ outcome: 'allowed' });
    expect(app.asked()).toHaveLength(1);
    expect(app.ran.map(({ text }) => text)).toEqual(['ls', 'pwd']);
  });
});
