import { createId } from '@tethercat/link';
import { PUSH_SUPPORT_PATH, type PushTarget, pushSupportSchema } from '@tethercat/protocol/relay';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { connectPair, error } from './support/connect.ts';
import { createSubscription } from './support/push-keys.ts';
import { startRelay, type TestRelay } from './support/server.ts';

let relay: TestRelay;
beforeAll(async () => {
  relay = await startRelay();
});
beforeEach(async () => {
  await relay.answerPushes([]);
  await relay.takePushes();
});
afterAll(() => relay.close());

const fcm: PushTarget = { service: 'fcm', token: 'fake:token_1-a' };

async function pairWithPush(target: PushTarget = fcm) {
  const pair = await connectPair(relay);
  const id = createId();
  pair.phone.sendText({ type: 'push.register', id, target });
  expect(await pair.phone.next()).toEqual({ type: 'ack', id });
  const push = (change: Record<string, unknown> = {}) =>
    pair.request({
      type: 'push.request',
      to: pair.phoneId,
      kind: 'attention',
      ref: createId(),
      badge: 1,
      ...change,
    });
  return { ...pair, push };
}

describe('푸시 전송', () => {
  it('보낼 수 있는 푸시를 알려 준다', async () => {
    const response = await fetch(relay.httpUrl + PUSH_SUPPORT_PATH);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(pushSupportSchema.parse(await response.json())).toEqual({
      fcm: true,
      vapidPublicKey: relay.vapidPublicKey,
    });
  });

  it('FCM에는 종류와 식별자, 문구의 이름만 보낸다', async () => {
    const { push, pcId } = await pairWithPush();
    const ref = createId();
    expect(await push({ ref, text: '메일 내용', title: '방 제목' })).toMatchObject({ type: 'ack' });

    const [sent, ...others] = await relay.takePushes();
    expect(others).toEqual([]);
    expect(sent?.url).toBe('https://fcm.googleapis.com/v1/projects/test-project/messages:send');
    expect(sent?.headers['authorization']).toBe('Bearer fake-access-token');
    expect(JSON.parse(sent?.body.toString('utf8') ?? '')).toEqual({
      message: {
        token: 'fake:token_1-a',
        data: { kind: 'attention', ref, pc: pcId },
        android: {
          priority: 'HIGH',
          ttl: '600s',
          notification: {
            title_loc_key: 'push_attention_title',
            body_loc_key: 'push_attention_body',
            channel_id: 'attention',
            tag: ref,
            visibility: 'PRIVATE',
          },
        },
      },
    });
  });

  it('아이폰에는 일반 문구만 암호화해 보낸다', async () => {
    const phone = createSubscription();
    const { push, pcId } = await pairWithPush(phone.target);
    const ref = createId();
    expect(await push({ ref, badge: 3 })).toMatchObject({ type: 'ack' });

    const [sent] = await relay.takePushes();
    if (!sent) throw new Error('보내지 않았습니다.');
    expect(sent.url).toBe(phone.target.endpoint);
    expect(sent.headers).toMatchObject({
      'content-encoding': 'aes128gcm',
      ttl: '600',
      urgency: 'high',
      topic: ref.replaceAll('-', ''),
    });
    expect(phone.decrypt(sent.body)).toEqual({
      web_push: 8030,
      app_badge: '3',
      notification: {
        title: '확인이 필요한 작업이 있어요',
        body: '눌러서 확인해 주세요.',
        lang: 'ko',
        dir: 'ltr',
        navigate: `https://app.example.com/?notification=${ref}&pc=${pcId}`,
        silent: false,
        app_badge: '3',
      },
    });

    const [, jwt, key] = /^vapid t=(.+), k=(.+)$/.exec(sent.headers['authorization'] ?? '') ?? [];
    expect(key).toBe(relay.vapidPublicKey);
    const [header = '', claims = '', signature = ''] = jwt?.split('.') ?? [];
    const { aud, exp } = z
      .object({ aud: z.string(), exp: z.number() })
      .parse(JSON.parse(Buffer.from(claims, 'base64url').toString()));
    expect(aud).toBe('https://web.push.apple.com');
    expect(exp * 1000 - Date.now()).toBeLessThan(24 * 60 * 60_000);
    const publicKey = await crypto.subtle.importKey(
      'raw',
      Buffer.from(relay.vapidPublicKey, 'base64url'),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const isValid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      Buffer.from(signature, 'base64url'),
      Buffer.from(`${header}.${claims}`),
    );
    expect(isValid).toBe(true);
  });

  it('아이폰의 앱이 영어면 알림도 영어로 보낸다', async () => {
    const phone = createSubscription();
    const { push } = await pairWithPush({ ...phone.target, language: 'en' });
    await push();
    const [sent] = await relay.takePushes();
    if (!sent) throw new Error('보내지 않았습니다.');
    expect(phone.decrypt(sent.body)).toMatchObject({
      notification: { title: 'A task needs your attention', body: 'Tap to review it.', lang: 'en' },
    });
  });

  it.each([
    ['토큰', fcm, 404, { error: { details: [{ errorCode: 'UNREGISTERED' }] } }],
    ['구독(404)', createSubscription().target, 404, {}],
    ['구독(410)', createSubscription().target, 410, {}],
  ])('만료된 %s은 지우고 다시 보내지 않는다', async (_, target, status, body) => {
    const { push, pcId } = await pairWithPush(target);
    await relay.answerPushes([{ status, body: JSON.stringify(body) }]);
    expect(await push()).toMatchObject({ type: 'error', code: 'PUSH_UNAVAILABLE' });
    expect(await relay.storageText(pcId)).not.toContain('push:');
    expect(await push()).toMatchObject({ type: 'error', code: 'PUSH_UNAVAILABLE' });
    expect(await relay.takePushes()).toHaveLength(1);
  });

  it('푸시 서버가 잠시 실패하면 한 번 더 보내고 주소는 남긴다', async () => {
    const { push } = await pairWithPush();
    await relay.answerPushes([{ status: 503, body: '' }]);
    expect(await push()).toMatchObject({ type: 'ack' });
    await relay.answerPushes([
      { status: 503, body: '' },
      { status: 503, body: '' },
    ]);
    expect(await push()).toMatchObject({ type: 'error', code: 'PUSH_UNAVAILABLE' });
    expect(await push()).toMatchObject({ type: 'ack' });
  });

  it('알림을 끄거나 폰을 해제하면 주소를 지운다', async () => {
    const off = await pairWithPush();
    const id = createId();
    off.phone.sendText({ type: 'push.unregister', id });
    expect(await off.phone.next()).toEqual({ type: 'ack', id });
    expect(await off.push()).toMatchObject({ code: 'PUSH_UNAVAILABLE' });

    const revoked = await pairWithPush();
    await revoked.request({ type: 'device.revoke', deviceId: revoked.phoneId });
    expect(await relay.storageText(revoked.pcId)).not.toContain('push:');
    expect(await relay.takePushes()).toEqual([]);
  });
});

describe('푸시 주소 등록', () => {
  it.each([
    'https://example.com/push',
    'http://web.push.apple.com/a',
    'https://web.push.apple.com.example.com/a',
    'https://evilpush.apple.com/a',
    'https://web.push.apple.com:8443/a',
    'https://web.push.apple.com@example.com/a',
    'https://example.com/https://web.push.apple.com/a',
    'https://fcm.googleapis.com/fcm/send/a',
    'https://127.0.0.1/a',
  ])('Apple의 푸시 서버가 아니면 거부한다: %s', async (endpoint) => {
    const { pcId, phone } = await connectPair(relay);
    const { target } = createSubscription(endpoint);
    phone.sendText({ type: 'push.register', id: createId(), target });
    expect(await phone.next()).toEqual(error('INVALID_MESSAGE'));
    expect(await relay.storageText(pcId)).not.toContain('push:');
  });

  it('PC는 폰의 주소를 바꿀 수 없고 폰은 푸시를 요청할 수 없다', async () => {
    const first = await connectPair(relay);
    first.pc.sendText({ type: 'push.register', id: createId(), target: fcm });
    expect(await first.pc.until('error')).toEqual(error('INVALID_MESSAGE'));

    const second = await connectPair(relay);
    second.phone.sendText({
      type: 'push.request',
      id: createId(),
      to: second.phoneId,
      kind: 'done',
      ref: createId(),
      badge: 0,
    });
    expect(await second.phone.next()).toEqual(error('INVALID_MESSAGE'));
  });

  it('토큰과 구독 주소를 로그에 남기지 않는다', async () => {
    const { push } = await pairWithPush();
    await push();
    const { target } = createSubscription('https://web.push.apple.com/secret-endpoint');
    await (await pairWithPush(target)).push();
    const logs = relay.logText();
    expect(logs).toContain('push.sent');
    for (const secret of [fcm.token, 'secret-endpoint', target.auth, 'fake-access-token']) {
      expect(logs).not.toContain(secret);
    }
  });
});
