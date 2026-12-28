import assert from 'node:assert/strict';
import test from 'node:test';
import { agentEnv, unexpectedTools } from '../src/agent.js';
import { isAllowedUrl } from '../src/browser.js';
import { SecretVault } from '../src/secrets.js';

test('비밀 값과 인코딩된 형태를 모두 제거한다', () => {
  const v = new SecretVault();
  v.add('p&ss "w0rd');
  const s = `a p&ss "w0rd b ${encodeURIComponent('p&ss "w0rd')} c ${JSON.stringify('p&ss "w0rd')}`;
  const out = v.redact(s);
  assert.ok(!out.includes('w0rd'), out);
  v.clear();
  assert.equal(v.redact(s), s);
});

test('허용 도메인만 통과한다', () => {
  const d = ['practice.expandtesting.com'];
  assert.ok(isAllowedUrl('https://practice.expandtesting.com/x', d));
  for (const u of ['http://practice.expandtesting.com', 'https://expandtesting.com', 'https://practice.expandtesting.com.evil.io',
    'https://evil.io/?practice.expandtesting.com', 'https://practice.expandtesting.com@evil.io', 'file:///c:/x', 'javascript:1', 'chrome://settings'])
    assert.ok(!isAllowedUrl(u, d), u);
});

test('에이전트 환경에 다른 Claude 자격 증명이 섞이지 않는다', () => {
  process.env.ANTHROPIC_API_KEY = 'x';
  process.env.CLAUDE_CODE_TEST = 'x';
  const e = agentEnv('C:/data/claude');
  assert.equal(e.ANTHROPIC_API_KEY, undefined);
  assert.equal(e.CLAUDE_CODE_TEST, undefined);
  assert.match(e.CLAUDE_CONFIG_DIR!, /claude$/);
});

test('계정 커넥터 같은 예상 밖의 도구를 찾아낸다', () => {
  assert.deepEqual(unexpectedTools(['mcp__tethercat__browser_open', 'mcp__claude_ai_Gmail__send_message', 'Bash']),
    ['mcp__claude_ai_Gmail__send_message', 'Bash']);
});
