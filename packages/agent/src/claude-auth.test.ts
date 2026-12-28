import { describe, expect, it, vi } from 'vitest';
import { ClaudeAuth, type ClaudeAuthState } from './claude-auth.js';
import type { ClaudeAccount, ClaudeCli, LoginMode } from './claude-cli.js';

class FakeCli implements ClaudeCli {
  account: ClaudeAccount = { signedIn: false };
  readonly started: LoginMode[] = [];
  readonly exits: ((ok: boolean) => void)[] = [];

  readAccount = async () => this.account;

  startLogin(mode: LoginMode) {
    this.started.push(mode);
    const index = this.exits.length;
    const finished = new Promise<boolean>((resolve) => {
      this.exits.push(resolve);
    });
    return { finished, cancel: () => this.exits[index]?.(false) };
  }

  logout = async () => {
    this.account = { signedIn: false };
  };
}

function setUp(loginTimeoutMs?: number) {
  const cli = new FakeCli();
  const changes: ClaudeAuthState[] = [];
  const auth = new ClaudeAuth({
    cli,
    onChange: (state) => changes.push(state),
    ...(loginTimeoutMs !== undefined && { loginTimeoutMs }),
  });
  return { cli, auth, changes };
}

const ended = (result: string) => ({ phase: 'ended', result });

describe('Claude 로그인', () => {
  it('실행 파일이 끝나면 실제 상태를 확인하고 성공으로 바꿉니다', async () => {
    const { cli, auth } = setUp();
    await auth.login('browser');
    expect(auth.state.login).toEqual({ phase: 'running', mode: 'browser' });
    cli.account = { signedIn: true, email: 'a@example.com', plan: 'pro' };
    cli.exits[0]?.(true);
    await vi.waitFor(() => expect(auth.state.login).toEqual(ended('succeeded')));
    expect(auth.state.account).toEqual({
      status: 'signed_in',
      email: 'a@example.com',
      plan: 'pro',
    });
  });

  it('정상 종료해도 로그인되지 않았으면 실패입니다', async () => {
    const { cli, auth } = setUp();
    await auth.login('browser');
    cli.exits[0]?.(true);
    await vi.waitFor(() => expect(auth.state.login).toEqual(ended('failed')));
  });

  it('취소와 시간 초과를 구분합니다', async () => {
    const cancelled = setUp();
    await cancelled.auth.login('browser');
    await cancelled.auth.cancelLogin();
    expect(cancelled.auth.state.login).toEqual(ended('cancelled'));

    const timedOut = setUp(5);
    await timedOut.auth.login('browser');
    await vi.waitFor(() => expect(timedOut.auth.state.login).toEqual(ended('timed_out')));
  });

  it('다시 열면 이전 시도를 끝내고, 그 결과를 화면에 보이지 않습니다', async () => {
    const { cli, auth, changes } = setUp();
    await auth.login('browser');
    await auth.login('console');
    expect(cli.started).toEqual(['browser', 'console']);
    expect(auth.state.login).toEqual({ phase: 'running', mode: 'console' });
    expect(changes.some((state) => state.login.phase === 'ended')).toBe(false);
  });

  it('동시에 두 번 눌러도 하나만 진행합니다', async () => {
    const { cli, auth } = setUp();
    await auth.login('browser');
    await Promise.all([auth.login('browser'), auth.login('browser')]);
    expect(cli.started).toHaveLength(2);
  });

  it('로그아웃하면 상태를 다시 확인합니다', async () => {
    const { cli, auth } = setUp();
    cli.account = { signedIn: true };
    await auth.refresh();
    expect(auth.state.account.status).toBe('signed_in');
    await auth.logout();
    expect(auth.state.account.status).toBe('signed_out');
  });

  it('실행 파일을 쓸 수 없으면 로그아웃 상태와 구분합니다', async () => {
    const { cli, auth } = setUp();
    cli.readAccount = () => Promise.reject(new Error('ENOENT'));
    await auth.refresh();
    expect(auth.state.account.status).toBe('unavailable');
  });
});
