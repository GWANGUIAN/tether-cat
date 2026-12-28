import path from 'node:path';
import { chromium, type BrowserContext, type Locator, type Page } from 'playwright-core';
import type { Config } from './config.js';

const SECRET_ATTR = 'data-tethercat-secret';
const MAX_SNAPSHOT = 30_000;

export function isAllowedUrl(url: string, domains: string[]): boolean {
  if (url === 'about:blank') return true;
  try {
    const u = new URL(url);
    const local = ['localhost', '127.0.0.1'].includes(u.hostname);
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return false;
    return domains.some((d) => u.hostname === d || u.hostname.endsWith('.' + d));
  } catch {
    return false;
  }
}

export class BrowserController {
  private ctx?: BrowserContext;
  private starting?: Promise<BrowserContext>;
  private page?: Page;

  constructor(private config: Config) {}

  private async context(): Promise<BrowserContext> {
    if (this.ctx) return this.ctx;
    this.starting ??= this.launch().finally(() => (this.starting = undefined));
    return this.starting;
  }

  private async launch() {
    const ctx = await chromium.launchPersistentContext(path.join(this.config.dataDir, 'chrome-profile'), {
      channel: 'chrome',
      headless: this.config.headless,
      viewport: { width: 1200, height: 850 },
    });
    ctx.setDefaultTimeout(15_000);
    ctx.setDefaultNavigationTimeout(30_000);
    // 최상위 화면이 허용 도메인 밖으로 이동하는 것을 막는다.
    await ctx.route('**/*', (route) => {
      const req = route.request();
      let topLevel = false;
      try {
        topLevel = req.isNavigationRequest() && req.frame().parentFrame() === null;
      } catch {
        topLevel = req.isNavigationRequest();
      }
      return topLevel && !isAllowedUrl(req.url(), this.config.allowedDomains)
        ? route.abort('blockedbyclient')
        : route.continue();
    });
    ctx.on('close', () => {
      this.ctx = undefined;
      this.page = undefined;
    });
    ctx.on('page', (p) => (this.page = p));
    this.ctx = ctx;
    return ctx;
  }

  private async current(): Promise<Page> {
    const ctx = await this.context();
    if (!this.page || this.page.isClosed()) this.page = ctx.pages().at(-1) ?? (await ctx.newPage());
    return this.page;
  }

  /** 리디렉션은 route로 잡히지 않으므로 동작 전후로 실제 주소를 다시 확인한다. */
  private assertAllowed(page: Page) {
    if (!isAllowedUrl(page.url(), this.config.allowedDomains)) {
      throw new Error(`허용되지 않은 도메인입니다: ${hostOf(page.url())}`);
    }
  }

  private async locate(page: Page, ref: string): Promise<Locator> {
    if (!/^[a-z0-9]+$/i.test(ref)) throw new Error('잘못된 ref입니다. browser_snapshot의 ref를 사용하세요.');
    const loc = page.locator(`aria-ref=${ref}`);
    if ((await loc.count()) !== 1) throw new Error(`ref ${ref}를 찾을 수 없습니다. browser_snapshot을 다시 호출하세요.`);
    return loc;
  }

  async host(): Promise<string> {
    const page = await this.current();
    this.assertAllowed(page);
    return hostOf(page.url());
  }

  async open(url: string) {
    if (!isAllowedUrl(url, this.config.allowedDomains)) {
      throw new Error(`허용되지 않은 주소입니다. 허용 도메인: ${this.config.allowedDomains.join(', ')}`);
    }
    const page = await this.current();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    return this.snapshot();
  }

  async snapshot(): Promise<string> {
    const page = await this.current();
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.waitForTimeout(400);
    this.assertAllowed(page);
    const raw = await page.ariaSnapshot({ mode: 'ai' });
    const lines = await Promise.all(raw.split('\n').map((l) => this.maskLine(page, l)));
    let body = lines.join('\n');
    if (body.length > MAX_SNAPSHOT) body = body.slice(0, MAX_SNAPSHOT) + '\n(이하 생략)';
    return `URL: ${page.url()}\n제목: ${await page.title()}\n\n${body}`;
  }

  /** ariaSnapshot은 비밀번호 칸의 값도 평문으로 내보내므로 민감한 칸의 값을 제거한다. */
  private async maskLine(page: Page, line: string): Promise<string> {
    const m = /^(\s*- (?:textbox|spinbutton|searchbox|combobox)\b.*?\[ref=(\w+)\][^:]*):\s*\S/.exec(line);
    if (!m) return line;
    let sensitive = true; // 확인하지 못하면 가린다
    try {
      sensitive = await page
        .locator(`aria-ref=${m[2]}`)
        .evaluate(
          (el, attr) => el.hasAttribute(attr) || (el as HTMLInputElement).type === 'password',
          SECRET_ATTR,
          { timeout: 2_000 },
        );
    } catch {}
    return sensitive ? `${m[1]}: [입력됨]` : line;
  }

  async click(ref: string) {
    const page = await this.current();
    this.assertAllowed(page);
    await (await this.locate(page, ref)).click();
    return this.snapshot();
  }

  async type(ref: string, text: string) {
    const page = await this.current();
    this.assertAllowed(page);
    const loc = await this.locate(page, ref);
    if (await loc.evaluate((el) => (el as HTMLInputElement).type === 'password')) {
      throw new Error('비밀번호 칸에는 직접 입력할 수 없습니다. request_user_input을 사용하세요.');
    }
    await loc.fill(text);
    return this.snapshot();
  }

  /** 입력 요청 전에 대상 칸이 모두 있는지 확인한다. */
  async checkFields(refs: string[]) {
    const page = await this.current();
    this.assertAllowed(page);
    for (const ref of refs) {
      if (!(await (await this.locate(page, ref)).isEditable())) throw new Error(`ref ${ref}는 입력 칸이 아닙니다.`);
    }
  }

  /** 사용자가 승인한 도메인과 현재 도메인이 같을 때만 값을 채운다. */
  async fillSecrets(expectedHost: string, values: { ref: string; value: string }[]) {
    const page = await this.current();
    for (const { ref, value } of values) {
      const host = await this.host();
      if (host !== expectedHost) throw new Error(`입력 대기 중 페이지가 ${host}(으)로 바뀌어 입력을 중단했습니다.`);
      const loc = await this.locate(page, ref);
      await loc.evaluate((el, attr) => el.setAttribute(attr, '1'), SECRET_ATTR);
      await loc.fill(value);
    }
  }

  async screenshot(): Promise<Buffer> {
    const page = await this.current();
    this.assertAllowed(page);
    return page.screenshot({
      type: 'jpeg',
      quality: 65,
      mask: [page.locator(`input[type=password], [${SECRET_ATTR}]`)],
      maskColor: '#1E293B',
    });
  }

  async close() {
    await this.ctx?.close().catch(() => {});
  }
}

function hostOf(url: string) {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}
