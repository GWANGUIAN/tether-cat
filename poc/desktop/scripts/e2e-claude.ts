// mock-site에서 실제 Claude로 시나리오 A(2회)와 B를 실행하고, 대화 기록 전체에서 비밀 값을 검색한다.
import fs from 'node:fs';
import path from 'node:path';
// @ts-ignore
import { startMockSite, TEST } from '../../mock-site/server.mjs';
import { loadConfig } from '../src/config.js';
import { TetherCore } from '../src/core.js';
import { FakePhone, rm, tmp } from '../test/helpers.js';

const slow = Number(process.env.SLOW_INPUT_MS ?? 0); // 입력을 늦게 보내 장시간 대기를 확인할 때 사용
const site = await startMockSite();
const real = loadConfig();
const testDir = tmp();
// 실제 앱의 페어링과 브라우저 프로필을 건드리지 않도록 로그인 폴더만 공유한다.
const config = { ...real, dataDir: testDir, port: 0, bindHost: '127.0.0.1', allowedDomains: ['localhost'], headless: process.env.HEADED !== '1' };
const core = await TetherCore.start(config);
core.on('log', (l) => console.log('  ' + l));
const before = Date.now();
const { phone } = await FakePhone.pair(core);
const values: Record<string, string> = { email: TEST.email, password: TEST.password, otp: TEST.otp };
let failed = false;
let delayed = false;
const only = process.env.ONLY?.split(','); // 예: ONLY=B

async function task(name: string, text: string, expectKinds: string[]) {
  if (only && !only.includes(name)) return;
  phone.send({ type: 'chat', id: name, text });
  const kinds: string[] = [];
  for (;;) {
    const m = await phone.next((x) => ['input_request', 'task_done', 'task_error'].includes(x.type), 240_000 + slow);
    if (m.type === 'input_request') {
      kinds.push(...m.fields.map((f: any) => f.kind));
      if (slow && !delayed) await new Promise((r) => setTimeout(r, slow));
      delayed = true;
      phone.answer(m, m.fields.map((f: any) => values[f.kind] ?? TEST.email));
      continue;
    }
    await phone.next((x) => x.type === 'running' && !x.running);
    const ok = m.type === 'task_done' && kinds.join() === expectKinds.join();
    failed ||= !ok;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: 입력 [${kinds}] ${m.durationMs ?? '-'}ms ${m.turns ?? '-'}턴\n  > ${m.text}`);
    return;
  }
}
try {
  await task('A1', `${site.url}/notes/app 에 로그인해서 '테더캣 테스트' 노트를 작성해. 설명은 'PoC'로 해.`, ['email', 'password']);
  await task('A2', `${site.url}/notes/app 에 '두 번째' 노트를 작성해. 설명은 'PoC'로 해.`, []);
  await task('B', `${site.url}/otp-login 에서 OTP 로그인을 해줘.`, ['email', 'otp']);
  if (!only) {
  const notesOk = site.notes.map((n: any) => n.title).join() === '테더캣 테스트,두 번째' && site.logins === 1;
  failed ||= !notesOk;
  console.log(`${notesOk ? 'PASS' : 'FAIL'} 사이트 상태: 노트 ${site.notes.length}개, 로그인 ${site.logins}회`);
  }

  // 모델에 전달된 대화 기록(jsonl)과 앱 로그에서 비밀 값 검색
  const root = path.join(real.claudeDir, 'projects');
  const files = fs.readdirSync(root, { recursive: true }).map((f) => path.join(root, String(f)))
    .filter((f) => f.endsWith('.jsonl') && fs.statSync(f).mtimeMs >= before);
  const text = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n') + core.logs.join('\n');
  const foreign = /mcp__claude_ai_\w+/.exec(text)?.[0];
  failed ||= !!foreign;
  console.log(`${foreign ? 'FAIL' : 'PASS'} 계정 커넥터 차단 ${foreign ?? ''}`);
  for (const k of ['password', 'otp']) {
    const leaked = [values[k], encodeURIComponent(values[k])].some((v) => text.includes(v));
    failed ||= leaked || !files.length;
    console.log(`${leaked || !files.length ? 'FAIL' : 'PASS'} ${k} 노출 검사 (기록 ${files.length}개, ${text.length}자)`);
  }
} finally {
  core.pairing.unpair();
  await core.stop();
  await site.close();
  rm(testDir);
}
process.exit(failed ? 1 : 0);
