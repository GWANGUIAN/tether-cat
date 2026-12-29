import type { BrowserHost, BrowserPort, BrowserSession, Clock, PathRules } from '@tethercat/core';
import { BrowserLock } from './chrome/browser-lock.js';
import { Chrome, type ChromeOptions } from './chrome/chrome.js';
import { hasChrome } from './chrome/find-chrome.js';
import type { AddressPolicy } from './policy/address.js';
import { PageSession } from './session/page-session.js';
import { createAskUserTool } from './tools/ask-user-tool.js';
import { createFileTools } from './tools/file-tools.js';
import { createFillMyInfoTool } from './my-info/fill-my-info-tool.js';
import { createInputTools } from './tools/input-tools.js';
import { createLoginTool } from './tools/login-tool.js';
import { createPageTools } from './tools/page-tools.js';
import { createPressTools } from './tools/press-tools.js';

export interface PlaywrightBrowserOptions {
  profileDir: string;
  /** 내려받은 파일을 두는 곳입니다. */
  downloadDir: string;
  clock: Clock;
  pathRules: PathRules;
  /** 부를 때마다 지금 설정을 돌려줍니다. */
  blockedSites: () => readonly string[];
  /** 이 PC의 테스트 사이트를 여는 테스트에서만 넣습니다. */
  testing?: { trustedOrigins: readonly string[]; launch?: ChromeOptions['launch'] };
}

/** 전용 Chrome으로 웹페이지를 다루는 `BrowserPort`입니다. */
export class PlaywrightBrowser implements BrowserPort {
  readonly #options: PlaywrightBrowserOptions;
  readonly #chrome: Chrome;
  readonly #lock: BrowserLock;

  constructor(options: PlaywrightBrowserOptions) {
    const { profileDir, clock, testing } = options;
    this.#options = options;
    this.#lock = new BrowserLock(clock);
    this.#chrome = new Chrome({
      profileDir,
      clock,
      policy: this.#policy,
      ...(testing?.launch && { launch: testing.launch }),
    });
  }

  isAvailable(): boolean {
    return hasChrome();
  }

  open(host: BrowserHost): BrowserSession {
    const session = new PageSession({
      chrome: this.#chrome,
      lock: this.#lock,
      host,
      policy: this.#policy,
      downloadDir: this.#options.downloadDir,
      pathRules: this.#options.pathRules,
    });
    return {
      tools: [
        ...createPageTools(session, this.#policy),
        ...createPressTools(session),
        ...createInputTools(session),
        createLoginTool(session),
        ...(host.myInfo ? [createFillMyInfoTool(session, host.myInfo)] : []),
        createAskUserTool(session),
        ...createFileTools(session),
      ],
      capture: () => session.capture(),
      close: () => session.close(),
    };
  }

  /** 앱을 끌 때 부릅니다. */
  stop(): Promise<void> {
    return this.#chrome.stop();
  }

  readonly #policy = (): AddressPolicy => ({
    blockedSites: this.#options.blockedSites(),
    trustedOrigins: this.#options.testing?.trustedOrigins ?? [],
  });
}
