import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore 타입 없는 테스트 사이트
import { startMockSite, TEST } from '../../mock-site/server.mjs';
import { FakePhone, refOf, scripted, startCore } from './helpers.js';

test('시나리오 A: 폰 입력으로 로그인해 노트를 쓰고, 두 번째는 세션을 재사용한다', async (t) => {
  const site = await startMockSite();
  const seen: string[] = [];
  const { core, stop } = await startCore(scripted(seen, async (call) => {
    let s = await call('browser_open', { url: `${site.url}/notes/app` });
    if (/textbox "Password"/.test(s)) {
      const email = refOf(s, /textbox "Email/), pw = refOf(s, /textbox "Password/), btn = refOf(s, /button "Login/);
      await assert.rejects(call('browser_type', { ref: pw, text: 'x' }), /request_user_input/);
      await call('request_user_input', { reason: '로그인', fields: [
        { ref: email, label: '이메일', kind: 'email' }, { ref: pw, label: '비밀번호', kind: 'password' }] });
      s = await call('browser_snapshot');
      assert.match(s, /textbox "Password".*\[입력됨\]/);
      await call('browser_screenshot');
      s = await call('browser_click', { ref: refOf(s, /button "Login/) ?? btn, what: 'Login' });
    }
    s = await call('browser_click', { ref: refOf(s, /link "Add Note/), what: 'Add Note' });
    s = await call('browser_type', { ref: refOf(s, /textbox "Title/), text: '테더캣 테스트' });
    s = await call('browser_type', { ref: refOf(s, /textbox "Description/), text: 'PoC' });
    s = await call('browser_click', { ref: refOf(s, /button "Create/), what: 'Create' });
    assert.match(s, /테더캣 테스트/);
    return '노트를 작성했습니다.';
  }));
  t.after(async () => { await stop(); await site.close(); });

  const { phone } = await FakePhone.pair(core);
  phone.send({ type: 'chat', id: '1', text: '노트 작성' });
  const req = await phone.next((m) => m.type === 'input_request');
  assert.match(req.host, /^localhost:/);
  phone.answer(req, [TEST.email, TEST.password]);
  await phone.next((m) => m.type === 'screenshot');
  await phone.next((m) => m.type === 'task_done');
  await phone.next((m) => m.type === 'running' && !m.running);
  assert.equal(site.notes.length, 1);

  phone.send({ type: 'chat', id: '2', text: '한 번 더' });
  await phone.next((m) => m.type === 'task_done');
  assert.equal(site.notes.length, 2);
  assert.equal(site.logins, 1);

  const all = seen.join('\n') + core.logs.join('\n') + JSON.stringify(phone.messages);
  assert.ok(!all.includes(TEST.password) && !all.includes(encodeURIComponent(TEST.password)), '비밀번호 노출');
});

test('시나리오 B: 이메일과 OTP를 차례로 요청하고 화면에 되돌아온 값도 가린다', async (t) => {
  const site = await startMockSite();
  const seen: string[] = [];
  const { core, stop } = await startCore(scripted(seen, async (call) => {
    let s = await call('browser_open', { url: `${site.url}/otp-login` });
    await call('request_user_input', { reason: '이메일', fields: [{ ref: refOf(s, /textbox/), label: '이메일', kind: 'email' }] });
    s = await call('browser_snapshot');
    s = await call('browser_click', { ref: refOf(s, /button/), what: 'Send' });
    await call('request_user_input', { reason: 'OTP', fields: [{ ref: refOf(s, /textbox/), label: '코드', kind: 'otp' }] });
    s = await call('browser_snapshot');
    s = await call('browser_click', { ref: refOf(s, /button/), what: 'Verify' });
    assert.match(s, /secure area/);
    return '완료';
  }));
  t.after(async () => { await stop(); await site.close(); });
  const { phone } = await FakePhone.pair(core);
  phone.send({ type: 'chat', id: '1', text: 'OTP' });
  phone.answer(await phone.next((m) => m.type === 'input_request' && m.fields[0].kind === 'email'), [TEST.email]);
  phone.answer(await phone.next((m) => m.type === 'input_request' && m.fields[0].kind === 'otp'), [TEST.otp]);
  const end = await phone.next((m) => m.type === 'task_done' || m.type === 'task_error');
  assert.equal(end.type, 'task_done', end.text);
  for (const v of [TEST.email, TEST.otp]) assert.ok(!seen.join('\n').includes(v), `노출: ${v}`);
});

test('허용 도메인 밖으로 나가는 이동을 막는다', async (t) => {
  const site = await startMockSite();
  const { core, stop } = await startCore();
  t.after(async () => { await stop(); await site.close(); });
  const b = core.browser;
  await assert.rejects(b.open('https://example.com/'), /허용되지 않은/);
  const s = await b.open(`${site.url}/evil`);
  const after = await b.click(refOf(s, /link "Leave/)).catch((e: Error) => e.message);
  assert.ok(!after.includes('Example Domain'), after);
  await assert.rejects(b.open(`${site.url}/evil-redirect`).then(() => b.host()));
  await assert.rejects(b.snapshot(), /허용되지 않은/);
});

test('입력 대기 중 도메인이 바뀌면 값을 넣지 않는다', async (t) => {
  const site = await startMockSite();
  const { core, stop } = await startCore();
  t.after(async () => { await stop(); await site.close(); });
  const s = await core.browser.open(`${site.url}/otp-login`);
  await assert.rejects(core.browser.fillSecrets('other.host', [{ ref: refOf(s, /textbox/), value: 'abcd' }]), /중단/);
  assert.ok(!(await core.browser.snapshot()).includes('[입력됨]'));
});
