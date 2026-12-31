import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { tr } from '@tethercat/i18n';
import type { Risk } from '@tethercat/protocol';
import type {
  BrowserContext,
  Dialog,
  Download,
  Frame,
  Page,
  Request,
  Route,
} from 'playwright-core';
import { browserError } from '../browser-error.js';
import {
  type AddressPolicy,
  type AddressProblem,
  bareHost,
  checkDocument,
  isAllowedResource,
  isInternalIp,
} from '../policy/address.js';
import { classifyDialog } from '../policy/classify-risk.js';

export const PROBLEM_TEXT: Record<AddressProblem, string> = {
  not_https: 'https가 아닌 주소라 열지 않았습니다.',
  internal: '이 PC나 내부망의 주소라 열지 않았습니다.',
  blocked_site: '사용자가 막은 사이트라 열지 않았습니다.',
  google_login:
    '구글 로그인 화면이라 멈췄습니다. 이 브라우저에서는 구글에 로그인하지 않습니다. 다른 방법으로 로그인하지 말고, 사용자에게 구글 연동을 써 달라고 안내하세요.',
};

/** 지금 하고 있는 동작 하나입니다. */
export interface Action {
  /** 사용자가 승인한 위험입니다. 승인 없이 하는 동작은 `none`입니다. */
  approved: Risk | 'none';
  /** 로그인처럼 승인 없이도 폼을 보낼 수 있는 동작입니다. */
  canSubmit: boolean;
  /** 사용자가 허용한 주소를 여는 동작이라, 주소에 내 정보가 있어도 막지 않습니다. */
  mayCarryMyInfo?: boolean;
  /** 지난번에 닫은 확인 창의 글입니다. 사용자가 이 글까지 보고 승인했습니다. */
  dialogText?: string;
}

/** 승인 없이 하려다 막은 일입니다. 같은 동작을 다시 하면 승인받습니다. */
export interface Escalation {
  risk: Risk;
  note: string;
  dialogText?: string;
}

export interface DownloadedFile {
  name: string;
  path: string;
}

export interface TabsOptions {
  context: BrowserContext;
  policy: () => AddressPolicy;
  downloadDir: string;
  /** 이번 작업에서 입력한 내 정보가 주소에 들어 있습니다. */
  carriesMyInfo: (url: string) => boolean;
}

/** 작업 하나가 연 탭입니다. 화면이 어디로 옮겨 가는지, 무엇을 띄우는지 지켜봅니다. */
export class Tabs {
  readonly #context: BrowserContext;
  readonly #policy: () => AddressPolicy;
  readonly #downloadDir: string;
  readonly #carriesMyInfo: (url: string) => boolean;
  readonly #pages = new Set<Page>();
  readonly #problems = new Map<Page, AddressProblem>();
  /** 아직 끝나지 않은 확인입니다. 화면을 읽기 전에 모두 기다립니다. */
  readonly #checks = new Set<Promise<void>>();
  /** 최상위 화면을 받고 있는 요청입니다. */
  readonly #loading = new Map<Page, Set<Request>>();
  readonly #notes: string[] = [];
  #current: Page | undefined;
  #action: Action | undefined;
  #escalation: Escalation | undefined;
  #isHandedOver = false;
  readonly downloads: DownloadedFile[] = [];

  constructor({ context, policy, downloadDir, carriesMyInfo }: TabsOptions) {
    this.#context = context;
    this.#policy = policy;
    this.#downloadDir = downloadDir;
    this.#carriesMyInfo = carriesMyInfo;
  }

  async start(): Promise<void> {
    this.#context.on('page', this.#onPage);
    await this.#context.route('**/*', this.#onRoute);
  }

  /** 연 탭을 모두 닫습니다. Chrome이 이미 꺼졌어도 됩니다. */
  async stop(): Promise<void> {
    this.#context.off('page', this.#onPage);
    await Promise.all(Array.from(this.#pages, (page) => page.close().catch(() => {})));
    this.#pages.clear();
    this.#current = undefined;
    await this.#context.unroute('**/*', this.#onRoute).catch(() => {});
  }

  get current(): Page | undefined {
    return this.#current;
  }

  get pages(): Page[] {
    return [...this.#pages];
  }

  select(page: Page): void {
    this.#current = page;
  }

  async create(): Promise<Page> {
    const page = await this.#context.newPage();
    this.#adopt(page);
    this.#current = page;
    return page;
  }

  get isHandedOver(): boolean {
    return this.#isHandedOver;
  }

  /** 사용자가 PC에서 직접 조작하는 동안에는 확인 창과 파일 창을 건드리지 않습니다. */
  setHandedOver(isHandedOver: boolean): void {
    this.#isHandedOver = isHandedOver;
    for (const page of this.#pages) this.#watchFileChooser(page);
  }

  /** 지난번에 읽은 뒤 생긴 일입니다. */
  takeNotes(): string[] {
    return this.#notes.splice(0);
  }

  /**
   * 동작하는 동안 승인하지 않은 전송과 확인 창을 막습니다. 막은 것이 있으면 돌려줍니다. 화면이 바뀔 때까지
   * 기다린 뒤에 끝납니다.
   */
  async act(page: Page, action: Action, run: () => Promise<void>): Promise<Escalation | undefined> {
    this.#action = action;
    this.#escalation = undefined;
    try {
      await run();
      await this.settle(page);
      return this.#escalation;
    } finally {
      this.#action = undefined;
    }
  }

  async settle(page: Page): Promise<void> {
    await page.waitForTimeout(400);
    const deadline = Date.now() + 15_000;
    while (!page.isClosed() && this.#isLoading(page) && Date.now() < deadline) {
      await page.waitForTimeout(100);
    }
    const shown = this.#current ?? page;
    await shown.waitForLoadState('domcontentloaded', { timeout: 10_000 }).catch(() => {});
    if (!shown.isClosed()) await shown.waitForTimeout(200);
  }

  /** 지금 화면과 모든 하위 프레임이 허용된 주소인지 확인합니다. 화면을 읽거나 건드리기 전후에 부릅니다. */
  async verify(page: Page): Promise<void> {
    while (this.#checks.size > 0) await Promise.all(this.#checks);
    for (const frame of page.frames()) this.#checkFrame(page, frame);
    const problem = this.#problems.get(page);
    if (problem) {
      this.#problems.delete(page);
      await page.goto('about:blank').catch(() => {});
      throw browserError(PROBLEM_TEXT[problem], 'PERMISSION_DENIED');
    }
    if (page.url().startsWith('chrome-error:')) {
      throw browserError('페이지를 열지 못했습니다. 주소와 인터넷 연결을 확인하세요.');
    }
  }

  readonly #onPage = (page: Page): void => {
    if (this.#pages.has(page)) return;
    // 작업이 누른 링크는 여는 탭을 알려 주지 않을 수 있어, 동작하는 동안 열린 탭은 모두 작업의 탭입니다.
    if (this.#action) this.#adoptPopup(page);
    else {
      void page
        .opener()
        .then((opener) => {
          if (opener && this.#pages.has(opener)) this.#adoptPopup(page);
        })
        .catch(() => {});
    }
  };

  #adoptPopup(page: Page): void {
    this.#adopt(page);
    this.#current = page;
    this.#notes.push('새 탭이 열려 그 탭으로 옮겼습니다.');
  }

  #adopt(page: Page): void {
    if (this.#pages.has(page)) return;
    this.#pages.add(page);
    page.on('close', () => {
      this.#pages.delete(page);
      this.#problems.delete(page);
      this.#loading.delete(page);
      if (this.#current === page) this.#current = this.pages.at(-1);
    });
    page.on('framenavigated', (frame) => this.#checkFrame(page, frame));
    page.on('dialog', (dialog) => void this.#onDialog(dialog).catch(() => {}));
    this.#watchFileChooser(page);
    page.on('download', (download) => void this.#save(download));
    page.on('request', (request) => {
      if (!isTopLevel(request)) return;
      const loading = this.#loading.get(page) ?? new Set();
      this.#loading.set(page, loading.add(request));
    });
    const finish = (request: Request) => this.#loading.get(page)?.delete(request);
    page.on('requestfailed', finish);
    page.on('response', (response) => {
      finish(response.request());
      if (!response.request().isNavigationRequest()) return;
      this.#track(this.#checkServer(page, response));
    });
  }

  /** 지켜보는 동안에는 PC에 파일 창이 뜨지 않습니다. */
  #watchFileChooser(page: Page): void {
    page.off('filechooser', this.#onFileChooser);
    if (!this.#isHandedOver) page.on('filechooser', this.#onFileChooser);
  }

  readonly #onFileChooser = (): void => {
    this.#notes.push('페이지가 파일을 고르려고 했습니다. 올리려면 browser_upload를 쓰세요.');
  };

  #isLoading = (page: Page): boolean => (this.#loading.get(page)?.size ?? 0) > 0;

  #track(check: Promise<void>): void {
    const tracked = check
      .catch(() => {})
      .finally(() => {
        this.#checks.delete(tracked);
      });
    this.#checks.add(tracked);
  }

  #checkFrame(page: Page, frame: Frame): void {
    const url = frame.url();
    if (url === '' || url.startsWith('chrome-error:')) return;
    const isMain = frame === page.mainFrame();
    const problem = checkDocument(url, this.#policy(), isMain);
    if (!problem) return;
    if (isMain) {
      this.#problems.set(page, problem);
      return;
    }
    this.#notes.push(`페이지 안의 화면 하나를 막았습니다. ${PROBLEM_TEXT[problem]}`);
    this.#track(frame.goto('about:blank').then(() => {}));
  }

  /** 이름은 공개 도메인이지만 실제로는 내부망에 연결된 화면입니다. */
  async #checkServer(
    page: Page,
    response: { url(): string; serverAddr(): Promise<{ ipAddress: string } | null> },
  ): Promise<void> {
    if (this.#policy().trustedOrigins.includes(originOf(response.url()))) return;
    const server = await response.serverAddr();
    if (server && isInternalIp(bareHost(server.ipAddress))) this.#problems.set(page, 'internal');
  }

  readonly #onRoute = async (route: Route, request: Request): Promise<void> => {
    try {
      if (await this.#allows(request)) await route.continue();
      // `aborted`는 지금 화면을 그대로 두고, 다른 이유는 오류 화면으로 바꿉니다.
      else await route.abort('aborted');
    } catch {
      // 탭이 닫히면 요청도 함께 사라집니다.
    }
  };

  async #allows(request: Request): Promise<boolean> {
    const url = request.url();
    if (!request.isNavigationRequest()) return isAllowedResource(url, this.#policy());
    const isMain = isTopLevel(request);
    const page = pageOf(request);
    const problem =
      checkDocument(url, this.#policy(), isMain) ??
      ((await this.#resolvesInside(url)) ? 'internal' : undefined);
    if (problem) {
      if (page && isMain) this.#notes.push(PROBLEM_TEXT[problem]);
      return false;
    }
    return !this.#isUnapprovedSubmit(request, isMain, page);
  }

  /** 승인받지 않은 동작이 폼을 보내려 했습니다. 버튼의 이름만 보고는 알 수 없었던 전송입니다. */
  #isUnapprovedSubmit(request: Request, isMain: boolean, page: Page | undefined): boolean {
    const action = this.#action;
    if (!action || action.canSubmit || action.approved !== 'none') return false;
    if (request.method() === 'GET') {
      const carries = action.mayCarryMyInfo !== true && this.#carriesMyInfo(request.url());
      if (!isMain || !carries) return false;
      this.#escalation = {
        risk: 'personal',
        note: tr(
          '페이지가 입력한 내 정보를 주소에 담아 보내려고 합니다.',
          'The page is trying to send the info you entered as part of a web address.',
        ),
      };
      return true;
    }
    const origin = request.headers()['origin'];
    // 광고처럼 다른 사이트의 프레임이 스스로 보내는 것은 이 동작과 관계가 없습니다.
    if (!isMain && page && origin !== originOf(page.url())) return false;
    this.#escalation = {
      risk: 'unknown',
      note: tr(
        '누르면 페이지가 내용을 서버로 보냅니다.',
        'Clicking this sends the page’s content to the server.',
      ),
    };
    return true;
  }

  async #resolvesInside(url: string): Promise<boolean> {
    if (!/^https?:/.test(url) || this.#policy().trustedOrigins.includes(originOf(url)))
      return false;
    // 찾지 못한 이름은 Chrome이 오류로 보여 줍니다.
    const found = await lookup(bareHost(new URL(url).hostname), { all: true }).catch(() => []);
    return found.some(({ address }) => isInternalIp(address));
  }

  async #onDialog(dialog: Dialog): Promise<void> {
    if (this.#isHandedOver) return;
    const message = dialog.message().slice(0, 500);
    switch (dialog.type()) {
      case 'alert':
        this.#notes.push(`페이지가 알림을 띄웠습니다: ${message}`);
        return dialog.accept();
      case 'beforeunload':
        return dialog.accept();
    }
    const risk = classifyDialog(message);
    const { approved = 'none', dialogText } = this.#action ?? {};
    const isApproved =
      dialog.type() === 'confirm' &&
      approved !== 'none' &&
      (risk === approved || risk === 'unknown' || dialogText === message);
    if (isApproved) return dialog.accept();
    this.#escalation = {
      risk,
      note: tr(`페이지의 확인 창: ${message}`, `Message from the page: ${message}`),
      dialogText: message,
    };
    return dialog.dismiss();
  }

  async #save(download: Download): Promise<void> {
    const name = safeFileName(download.suggestedFilename());
    try {
      await mkdir(this.#downloadDir, { recursive: true });
      const path = join(this.#downloadDir, `${randomUUID().slice(0, 8)}-${name}`);
      await download.saveAs(path);
      this.downloads.push({ name, path });
      this.#notes.push(`파일을 받았습니다: ${name}. browser_downloads로 볼 수 있습니다.`);
    } catch {
      this.#notes.push(`파일을 받지 못했습니다: ${name}`);
    }
  }
}

function isTopLevel(request: Request): boolean {
  if (!request.isNavigationRequest()) return false;
  try {
    return request.frame().parentFrame() === null;
  } catch {
    // 새 창을 여는 첫 요청에는 아직 프레임이 없습니다.
    return true;
  }
}

function pageOf(request: Request): Page | undefined {
  try {
    return request.frame().page();
  } catch {
    return undefined;
  }
}

const originOf = (url: string) => (URL.canParse(url) ? new URL(url).origin : '');

/** 페이지가 정한 이름입니다. 폴더를 벗어나거나 숨은 문자가 든 이름을 막습니다. */
export function safeFileName(name: string): string {
  const cleaned = name
    // oxlint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f\p{Cf}]/gu, '_')
    .replace(/^[. ]+|[. ]+$/g, '');
  const extension = extname(cleaned).slice(0, 20);
  const base = cleaned.slice(0, cleaned.length - extname(cleaned).length).slice(0, 100);
  return `${base === '' ? 'download' : base}${extension}`;
}
