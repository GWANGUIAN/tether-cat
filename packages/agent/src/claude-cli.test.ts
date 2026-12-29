import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { findBundledExecutable } from './bundled-executable.js';
import { createClaudeCli, parseAuthStatus } from './claude-cli.js';
import { createClaudeEnv } from './claude-env.js';

describe('환경 격리', () => {
  it('다른 Claude 프로그램의 인증 변수를 빼고 전용 폴더를 넣습니다', () => {
    const env = createClaudeEnv(
      {
        PATH: 'x',
        CLAUDE_CODE_OAUTH_TOKEN: 'secret',
        claude_config_dir: 'other',
        ANTHROPIC_API_KEY: 'secret',
        Anthropic_Base_Url: 'other',
        EMPTY: undefined,
      },
      'C:\\data\\claude',
    );
    expect(env).toEqual({
      PATH: 'x',
      CLAUDE_CONFIG_DIR: 'C:\\data\\claude',
      CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1',
    });
  });
});

describe('로그인 상태 읽기', () => {
  const status = { loggedIn: true, authMethod: 'claude.ai', email: 'a@example.com' };

  it('구독 로그인만 로그인한 것으로 봅니다', () => {
    expect(parseAuthStatus(JSON.stringify({ ...status, subscriptionType: 'pro' }))).toEqual({
      signedIn: true,
      email: 'a@example.com',
      plan: 'pro',
    });
    expect(parseAuthStatus(JSON.stringify({ ...status, authMethod: 'api_key' }))).toEqual({
      signedIn: false,
    });
    expect(parseAuthStatus('{"loggedIn":false,"authMethod":"none"}')).toEqual({ signedIn: false });
  });

  it('형식이 다르면 로그인하지 않은 것으로 넘기지 않고 오류를 냅니다', () => {
    expect(() => parseAuthStatus('{}')).toThrow('loggedIn');
    expect(() => parseAuthStatus('unexpected')).toThrow('JSON');
  });
});

describe('공식 실행 파일', () => {
  const configDir = mkdtempSync(join(tmpdir(), 'tethercat-claude-'));
  const launcher = {
    console: () => {
      throw new Error('쓰지 않습니다.');
    },
  };
  afterAll(() => rmSync(configDir, { recursive: true, force: true, maxRetries: 5 }));

  it('빈 전용 폴더에서는 이 PC의 다른 로그인과 관계없이 로그아웃 상태입니다', async () => {
    const cli = createClaudeCli({ executable: findBundledExecutable(), configDir }, launcher);
    expect(await cli.readAccount()).toEqual({ signedIn: false });
  }, 60_000);

  it('실행 파일이 없으면 오류를 냅니다', async () => {
    const cli = createClaudeCli(
      { executable: join(configDir, 'missing.exe'), configDir },
      launcher,
    );
    await expect(cli.readAccount()).rejects.toThrow('ENOENT');
    expect(await cli.startLogin('browser').finished).toBe(false);
  });
});
