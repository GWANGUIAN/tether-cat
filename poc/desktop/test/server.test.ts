import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentRunner } from '../src/agent.js';
import { FakePhone, parseLink, startCore } from './helpers.js';

const echo: AgentRunner = async (p) => ({ text: `ok ${p}`, turns: 1, durationMs: 0 });
/** 폰 입력을 받을 때까지 멈추는 작업 */
const asking: AgentRunner = async (_p, d) => {
  const v = await d.askUser('localhost', '로그인', [{ ref: 'e1', label: '비밀번호', kind: 'password' }]);
  d.log(`받은 값 ${v[0]}`);
  return { text: `끝 ${v[0]}`, turns: 1, durationMs: 0 };
};

test('페어링 코드는 한 번만 쓸 수 있고 토큰으로 재연결된다', async (t) => {
  const { core, stop } = await startCore(echo);
  t.after(stop);
  const { port, fingerprint, code } = parseLink(core.createLink().link);
  const a = await FakePhone.connect(port, fingerprint, { code });
  const { token } = await a.next((m) => m.type === 'hello_ok');
  const b = await FakePhone.connect(port, fingerprint, { code });
  assert.equal((await b.next((m) => m.type === 'hello_error')).reason, 'bad_code');
  assert.equal(await b.closeCode(), 4003);
  const c = await FakePhone.connect(port, fingerprint, { token });
  await c.next((m) => m.type === 'hello_ok');
  assert.equal(await a.closeCode(), 4004);
  core.unpair();
  assert.equal(await c.closeCode(), 4003);
  const d = await FakePhone.connect(port, fingerprint, { token });
  assert.equal((await d.next((m) => m.type === 'hello_error')).reason, 'unpaired');
});

test('잘못된 토큰, 지문, 인증 전 메시지를 거부한다', async (t) => {
  const { core, stop } = await startCore(echo);
  t.after(stop);
  const { port, fingerprint } = await FakePhone.pair(core);
  const bad = await FakePhone.connect(port, fingerprint, { token: 'nope' });
  assert.equal(await bad.closeCode(), 4003);
  await assert.rejects(FakePhone.connect(port, '0'.repeat(64), { token: 'x' }), /fingerprint/);
  const early = await FakePhone.connect(port, fingerprint, { type: 'chat', id: '1', text: 'hi' });
  assert.equal(await early.closeCode(), 4001);
});

test('페어링 코드를 5번 틀리면 폐기된다', async (t) => {
  const { core, stop } = await startCore(echo);
  t.after(stop);
  const { code } = parseLink(core.createLink().link);
  for (let i = 0; i < 5; i++) assert.equal(core.pairing.redeem('x', 'a'), null);
  assert.equal(core.pairing.redeem(code, 'a'), null);
});

test('같은 채팅 재전송은 한 번만 실행된다', async (t) => {
  let runs = 0;
  const { core, stop } = await startCore(async (...a) => (runs++, echo(...a)));
  t.after(stop);
  const { phone } = await FakePhone.pair(core);
  phone.send({ type: 'chat', id: 'same', text: 'hi' });
  await phone.next((m) => m.type === 'task_done');
  phone.send({ type: 'chat', id: 'same', text: 'hi' });
  phone.send({ type: 'chat', id: 'other', text: 'hi' });
  await phone.next((m) => m.type === 'task_done');
  assert.equal(runs, 2);
});

test('재연결하면 대기 중인 입력 카드가 다시 오고 작업이 이어진다', async (t) => {
  const { core, stop } = await startCore(asking);
  t.after(stop);
  const { phone, token, port, fingerprint } = await FakePhone.pair(core);
  phone.send({ type: 'chat', id: '1', text: 'go' });
  const req = await phone.next((m) => m.type === 'input_request');
  phone.ws.terminate();
  const again = await FakePhone.connect(port, fingerprint, { token });
  const st = await again.next((m) => m.type === 'status');
  assert.equal(st.pendingInput.id, req.id);
  assert.equal(st.running, true);
  again.answer(st.pendingInput, ['hunter2-secret']);
  const done = await again.next((m) => m.type === 'task_done');
  assert.ok(!JSON.stringify(done).includes('hunter2'), '완료 메시지에서 제거');
  assert.ok(!core.logs.join().includes('hunter2'), '로그에서 제거');
});

test('입력 취소, 시간 초과, 작업 취소를 처리한다', async (t) => {
  const { core, stop } = await startCore(asking, { inputTimeoutMs: 300 });
  t.after(stop);
  const { phone } = await FakePhone.pair(core);
  phone.send({ type: 'chat', id: '1', text: 'go' });
  const r1 = await phone.next((m) => m.type === 'input_request');
  phone.send({ type: 'input_response', id: r1.id, cancelled: true });
  assert.match((await phone.next((m) => m.type === 'task_error')).text, /취소/);
  await phone.next((m) => m.type === 'running' && !m.running);
  phone.send({ type: 'chat', id: '2', text: 'go' });
  assert.match((await phone.next((m) => m.type === 'task_error')).text, /초과/);
  await phone.next((m) => m.type === 'running' && !m.running);
  phone.send({ type: 'chat', id: '3', text: 'go' });
  await phone.next((m) => m.type === 'input_request' && m.id !== r1.id && m.expiresAt > Date.now());
  phone.send({ type: 'cancel' });
  assert.match((await phone.next((m) => m.type === 'task_error')).text, /취소했습니다/);
});
