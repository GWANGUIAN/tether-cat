import type { Clock } from '@tethercat/core';
import { tr } from '@tethercat/protocol';
import { type BrowserContext, chromium } from 'playwright-core';
import { browserError } from '../browser-error.js';
import { type AddressPolicy, hostResolverRules } from '../policy/address.js';
import { prepareProfile } from './profile.js';

/** 다음 작업이 곧 쓸 수 있어 바로 닫지 않습니다. */
export const IDLE_CLOSE_MS = 10 * 60_000;

export interface ChromeOptions {
  /** 이 앱만 쓰는 프로필입니다. 사용자의 평소 Chrome과 섞이지 않습니다. */
  profileDir: string;
  clock: Clock;
  policy: () => AddressPolicy;
  /** 테스트에서 화면 없는 Chromium을 쓸 때만 바꿉니다. */
  launch?: { channel: string | undefined; headless: boolean; chromiumSandbox: boolean };
}

const DEFAULT_LAUNCH = { channel: 'chrome', headless: false, chromiumSandbox: true };

/** 전용 Chrome 하나를 켜고 끕니다. 필요할 때 켜고, 꺼지면 다음에 새로 켭니다. */
export class Chrome {
  readonly #options: ChromeOptions;
  #context: Promise<BrowserContext> | undefined;
  #cancelIdle = () => {};

  constructor(options: ChromeOptions) {
    this.#options = options;
  }

  async open(): Promise<BrowserContext> {
    this.#cancelIdle();
    const context = (this.#context ??= this.#launch());
    try {
      return await context;
    } catch (error) {
      if (this.#context === context) this.#context = undefined;
      throw error;
    }
  }

  /** 작업이 끝났습니다. 한동안 쓰지 않으면 닫습니다. */
  release(): void {
    this.#cancelIdle();
    if (!this.#context) return;
    this.#cancelIdle = this.#options.clock.schedule(IDLE_CLOSE_MS, () => void this.stop());
  }

  async stop(): Promise<void> {
    this.#cancelIdle();
    const context = this.#context;
    this.#context = undefined;
    await context?.then((opened) => opened.close()).catch(() => {});
  }

  async #launch(): Promise<BrowserContext> {
    const { profileDir, policy } = this.#options;
    const { channel, headless, chromiumSandbox } = this.#options.launch ?? DEFAULT_LAUNCH;
    let context: BrowserContext;
    try {
      await prepareProfile(profileDir);
      context = await chromium.launchPersistentContext(profileDir, {
        ...(channel !== undefined && { channel }),
        headless,
        chromiumSandbox,
        viewport: { width: 1200, height: 850 },
        // 앱이 가로채지 못하는 요청을 보내므로 막습니다.
        serviceWorkers: 'block',
        acceptDownloads: true,
        env: browserEnv(),
        args: [`--host-resolver-rules=${hostResolverRules(policy())}`],
      });
    } catch (error) {
      throw browserError(launchFailure(error));
    }
    context.setDefaultTimeout(10_000);
    context.setDefaultNavigationTimeout(30_000);
    const opened = this.#context;
    context.on('close', () => {
      if (this.#context === opened) this.#context = undefined;
    });
    return context;
  }
}

function launchFailure(error: unknown): string {
  const text = error instanceof Error ? error.message : '';
  if (/is not found|doesn't exist/i.test(text)) {
    return tr(
      'PC에 Chrome이 없습니다. Chrome을 설치한 뒤 다시 시도해 주세요.',
      'Chrome isn’t installed on your PC. Install Chrome and try again.',
    );
  }
  if (/existing browser session|already in use|ProcessSingleton|SingletonLock/i.test(text)) {
    return tr(
      'TetherCat 전용 Chrome이 이미 켜져 있습니다. PC에서 그 창을 닫은 뒤 다시 시도해 주세요.',
      'TetherCat’s own Chrome is already open. Close that window on your PC and try again.',
    );
  }
  return tr(
    'PC에서 Chrome을 켜지 못했습니다. TetherCat 전용 Chrome 창이 남아 있으면 닫고 다시 시도해 주세요.',
    'Couldn’t start Chrome on your PC. If TetherCat’s Chrome window is still open, close it and try again.',
  );
}

/** 웹페이지를 여는 프로그램에 앱과 Claude의 설정을 넘기지 않습니다. */
function browserEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && !/^(CLAUDE|ANTHROPIC|TETHERCAT)/i.test(name)) env[name] = value;
  }
  return env;
}
