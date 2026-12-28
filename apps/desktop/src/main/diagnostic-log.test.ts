import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DiagnosticLog, redact } from './diagnostic-log.js';

describe('진단 로그', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tethercat-log-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('주소와 토큰처럼 보이는 값을 가리고 기기 ID는 남깁니다', () => {
    expect(redact('https://claude.ai/oauth/authorize?code=abc 확인')).toBe('[주소] 확인');
    expect(redact('sk-ant-oat01-abcdefghijklmnop')).toBe('[가림]');
    expect(redact('0b7c2f0e-55a5-4c39-9d5b-3a1f1f0c8a01')).toBe(
      '0b7c2f0e-55a5-4c39-9d5b-3a1f1f0c8a01',
    );
  });

  it('오류의 문구는 남기지 않고 종류와 위치만 남깁니다', () => {
    const log = new DiagnosticLog(dir);
    log.writeError('test.failed', new TypeError('비밀 내용'));
    const [line] = log.readRecent(10);
    expect(line).toMatch(/test\.failed error=TypeError at=.*diagnostic-log\.test\.ts/);
    expect(line).not.toContain('비밀 내용');
  });

  it('한 줄에 하나씩 최근 기록을 돌려줍니다', () => {
    const log = new DiagnosticLog(dir);
    log.write('a', { text: '두\n줄' });
    log.write('b');
    expect(log.readRecent(1)).toHaveLength(1);
    expect(log.readRecent(10)).toHaveLength(2);
  });
});
