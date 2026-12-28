import { describe, expect, it } from 'vitest';
import { describeRequest, pcMessageSchema, phoneRequestSchema } from './messages.js';

const id = '11111111-1111-4111-8111-111111111111';
const SECRET = 'hunter2-비밀';

describe('phoneRequestSchema', () => {
  it('비밀 값이 든 요청이 틀려도 오류에 값을 넣지 않는다', () => {
    const inputs = [
      { id, type: 'secret.respond', requestId: 'x', response: { kind: 'values', values: SECRET } },
      { id, type: 'secret.respond', requestId: id, response: { kind: SECRET } },
      { id, type: 'secret.respond', requestId: id, response: SECRET },
      { id, type: SECRET },
    ];
    for (const input of inputs) {
      const { error } = phoneRequestSchema.safeParse(input);
      expect(error).toBeDefined();
      expect(`${String(error)}${JSON.stringify(error)}${error?.stack}`).not.toContain(SECRET);
    }
  });

  it('로그용 설명에는 내용이 없다', () => {
    const request = phoneRequestSchema.parse({
      id,
      type: 'secret.respond',
      requestId: id,
      response: { kind: 'values', values: { password: SECRET } },
    });
    expect(describeRequest(request)).toEqual({ id, type: 'secret.respond' });
  });

  it('모르는 필드는 무시한다', () => {
    expect(phoneRequestSchema.parse({ id, type: 'sync.start', cursors: {}, extra: 1 })).toEqual({
      id,
      type: 'sync.start',
      cursors: {},
    });
  });
});

describe('pcMessageSchema', () => {
  it('모르는 임시 상태만 빼고 나머지를 읽는다', () => {
    const delta = {
      kind: 'text.delta',
      roomId: id,
      runId: id,
      messageId: id,
      offset: 0,
      text: '안',
    };
    expect(
      pcMessageSchema.parse({ type: 'ephemeral', items: [delta, { kind: 'hologram' }, null] }),
    ).toEqual({ type: 'ephemeral', items: [delta] });
  });
});
