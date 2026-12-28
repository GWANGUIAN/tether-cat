import type { ClaudeCli, LoginMode, LoginProcess } from './claude-cli.js';

/** 메일로 받은 코드를 입력하는 시간까지 넉넉히 기다립니다. */
const LOGIN_TIMEOUT_MS = 10 * 60_000;

export type ClaudeAccountState =
  | { status: 'checking' | 'signed_out' }
  /** 실행 파일을 실행하지 못했습니다. */
  | { status: 'unavailable' }
  | { status: 'signed_in'; email?: string; plan?: string };

export type ClaudeLoginResult = 'succeeded' | 'cancelled' | 'timed_out' | 'failed';

export type ClaudeLoginState =
  | { phase: 'idle' }
  | { phase: 'running'; mode: LoginMode }
  | { phase: 'ended'; result: ClaudeLoginResult };

export interface ClaudeAuthState {
  account: ClaudeAccountState;
  login: ClaudeLoginState;
}

export interface ClaudeAuthOptions {
  cli: ClaudeCli;
  onChange: (state: ClaudeAuthState) => void;
  loginTimeoutMs?: number;
}

interface Attempt {
  process: LoginProcess;
  /** 앱이 끝냈다면 그 이유입니다. */
  stopped?: 'cancelled' | 'timed_out' | 'replaced';
  done: Promise<void>;
}

/** Claude 로그인 상태입니다. 로그인은 공식 실행 파일이 하고, 앱은 시작과 결과만 압니다. */
export class ClaudeAuth {
  readonly #options: ClaudeAuthOptions;
  #state: ClaudeAuthState = { account: { status: 'checking' }, login: { phase: 'idle' } };
  #attempt: Attempt | undefined;

  constructor(options: ClaudeAuthOptions) {
    this.#options = options;
  }

  get state(): ClaudeAuthState {
    return this.#state;
  }

  async refresh(): Promise<void> {
    this.#update({ account: await this.#readAccount() });
  }

  /** 이미 진행 중이면 끝내고 새로 시작합니다. 브라우저 창을 닫았을 때 다시 여는 방법이기도 합니다. */
  async login(mode: LoginMode): Promise<void> {
    await this.#stop('replaced');
    // 기다리는 동안 다른 호출이 먼저 시작했을 수 있습니다.
    if (this.#attempt) return;
    const process = this.#options.cli.startLogin(mode);
    const attempt: Attempt = { process, done: Promise.resolve() };
    this.#attempt = attempt;
    this.#update({ login: { phase: 'running', mode } });
    attempt.done = this.#watch(attempt);
  }

  cancelLogin(): Promise<void> {
    return this.#stop('cancelled');
  }

  async logout(): Promise<void> {
    await this.#stop('cancelled');
    await this.#options.cli.logout();
    this.#update({ login: { phase: 'idle' } });
    await this.refresh();
  }

  async #watch(attempt: Attempt): Promise<void> {
    const timer = setTimeout(() => {
      attempt.stopped ??= 'timed_out';
      attempt.process.cancel();
    }, this.#options.loginTimeoutMs ?? LOGIN_TIMEOUT_MS);
    const exitedNormally = await attempt.process.finished;
    clearTimeout(timer);

    // 취소를 누르기 직전에 로그인이 끝났을 수 있어, 어떻게 끝났든 실제 상태를 확인합니다.
    const account = await this.#readAccount();
    this.#attempt = undefined;
    if (attempt.stopped === 'replaced') return;
    const signedIn = exitedNormally && account.status === 'signed_in';
    const result = signedIn ? 'succeeded' : (attempt.stopped ?? 'failed');
    this.#update({ account, login: { phase: 'ended', result } });
  }

  async #stop(reason: 'cancelled' | 'replaced'): Promise<void> {
    const attempt = this.#attempt;
    if (!attempt) return;
    attempt.stopped ??= reason;
    attempt.process.cancel();
    await attempt.done;
  }

  async #readAccount(): Promise<ClaudeAccountState> {
    try {
      const { signedIn, ...account } = await this.#options.cli.readAccount();
      return signedIn ? { status: 'signed_in', ...account } : { status: 'signed_out' };
    } catch {
      // 원래 오류에는 출력이 들어 있을 수 있습니다. 화면에는 실행할 수 없다고 알립니다.
      return { status: 'unavailable' };
    }
  }

  #update(patch: Partial<ClaudeAuthState>): void {
    this.#state = { ...this.#state, ...patch };
    this.#options.onChange(this.#state);
  }
}
