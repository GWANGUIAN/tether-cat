import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type BrowserContext, type Browser, devices, type Page, webkit } from 'playwright';
import { afterEach, beforeAll, expect, inject, it, onTestFailed } from 'vitest';
import {
  APPROVAL_LINK,
  installPc,
  type PcInstallation,
  startPc,
  type TestPc,
} from '../support/pc.js';

const relayUrl = inject('relayUrl');
const webAppUrl = inject('webAppUrl');
const screenshots = resolve(import.meta.dirname, '../../dist/screenshots');

let browser: Browser;
let installation: PcInstallation;
let pc: TestPc;
let context: BrowserContext | undefined;
/** 켜면 중계 서버로 새로 여는 연결을 바로 끊습니다. */
let isAirplaneMode = false;

// 준비가 모두 끝났을 때만 정리합니다. 브라우저가 없을 때 그 오류만 보이게 합니다.
beforeAll(async () => {
  mkdirSync(screenshots, { recursive: true });
  browser = await webkit.launch();
  installation = await installPc(relayUrl);
  pc = await startPc(installation);
  return async () => {
    await pc.stop();
    await browser.close();
    rmSync(installation.root, { recursive: true, force: true });
  };
});
afterEach(async () => {
  await context?.close();
  context = undefined;
  isAirplaneMode = false;
  for (const { id } of pc.store.devices.list()) await pc.revoke(id);
});

/** 홈 화면에서 연 것처럼 보이게 합니다. 실제 아이폰의 홈 화면 앱은 아닙니다. */
function pretendInstalled(): void {
  const original = window.matchMedia.bind(window);
  window.matchMedia = (query) =>
    query === '(display-mode: standalone)' ? original('all') : original(query);
}

async function openPage({ installed = true, userAgent = '', path = '/' } = {}): Promise<Page> {
  context = await browser.newContext({
    ...devices['iPhone 15'],
    locale: 'ko-KR',
    ...(userAgent !== '' && { userAgent }),
  });
  if (installed) await context.addInitScript(pretendInstalled);
  const relayPort = new URL(relayUrl).port;
  await context.routeWebSocket(
    (url) => url.port === relayPort,
    (socket) => {
      if (isAirplaneMode) void socket.close();
      else socket.connectToServer();
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  keepConsoleOnFailure(page);
  await page.goto(new URL(path, webAppUrl).href);
  return page;
}

/**
 * 비행기 모드를 흉내 냅니다. WebKit의 `setOffline`은 화면 파일 요청만 막고 WebSocket은 막지 않아,
 * 중계 서버 연결도 직접 끊습니다. 이미 열린 연결은 그대로라 바꾼 뒤에 다시 엽니다.
 */
async function setAirplaneMode(on: boolean): Promise<void> {
  isAirplaneMode = on;
  await context?.setOffline(on);
}

/** 실패하면 앱이 남긴 연결 기록을 스크린샷 옆에 저장합니다. 대화 내용은 기록에 없습니다. */
function keepConsoleOnFailure(page: Page): void {
  const lines: string[] = [];
  page.on('console', (message) => lines.push(`${message.type()} ${message.text()}`));
  onTestFailed(({ task }) => {
    const name = task.name.replaceAll(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60);
    writeFileSync(resolve(screenshots, `failed-${name}.log`), lines.join('\n'));
  });
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: resolve(screenshots, `${name}.png`), animations: 'disabled' });

/** 카메라 대신 코드로 연결합니다. 시험 환경에는 카메라가 없어 저절로 코드 입력으로 넘어갑니다. */
async function pair(page: Page, target = pc): Promise<void> {
  await page.getByRole('button', { name: 'QR 스캔' }).click();
  await page.getByText('카메라를 쓸 수 없습니다').waitFor();
  await page.getByRole('button', { name: '다른 중계 서버 사용' }).click();
  await page.getByLabel('중계 서버 주소').fill(relayUrl);
  await page.getByLabel('8자리 중 1번째 숫자').click();
  await page.keyboard.type(await target.createCode());
  await page.getByRole('button', { name: '연결', exact: true }).click();
  await page.getByText('두 화면의 숫자가 같나요?').waitFor();
  await page.getByRole('button', { name: '같아요' }).click();
  // 두 번째 PC부터는 이름을 정하는 화면이 먼저 나옵니다.
  const isFirst = target === pc;
  if (isFirst) await page.getByRole('navigation', { name: '주 메뉴' }).waitFor();
  else await page.getByText('연결했어요').waitFor();
}

const answered = (page: Page, text: string) =>
  page
    .getByRole('region', { name: '대화' })
    .getByText(`답변: ${text}`)
    .waitFor({ timeout: 20_000 });

async function sendText(page: Page, text: string): Promise<void> {
  await page.getByRole('textbox', { name: '메시지' }).fill(text);
  await page.getByRole('button', { name: '보내기', exact: true }).click();
}

/** 화면에는 저장이 끝나기 전에 먼저 보입니다. 폰에 저장된 뒤에 앱을 다시 열어야 합니다. */
async function savedInOutbox(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        // 저장소의 이름에는 연결한 PC의 ID가 붙습니다.
        const names = (await indexedDB.databases()).map(({ name = '' }) => name);
        const name = names.find((item) => /^tethercat-[0-9a-f]{8}-/.test(item)) ?? '';
        const db = await new Promise<IDBDatabase>((done, fail) => {
          const request = indexedDB.open(name);
          request.addEventListener('success', () => done(request.result));
          request.addEventListener('error', () => fail(new Error('열지 못했습니다.')));
        });
        const count = await new Promise<number>((done) => {
          const request = db.transaction('outbox').objectStore('outbox').count();
          request.addEventListener('success', () => done(request.result));
        });
        db.close();
        return count;
      }),
    )
    .toBe(1);
}

it('연결해 채팅하고, 끊긴 채 다시 열어도 대화가 보이며 보낸 글은 한 번만 실행됩니다', async () => {
  const violations: string[] = [];
  const page = await openPage();
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  await page.getByText('PC와 연결해 주세요').waitFor();
  await shot(page, '2-connect');
  await pair(page);
  expect(pc.store.devices.list().map(({ name }) => name)).toEqual(['아이폰']);

  await page.getByRole('button', { name: '새 채팅' }).first().click();
  await sendText(page, '오늘 일정 정리해 줘');
  await answered(page, '오늘 일정 정리해 줘');
  await shot(page, '3-chat');

  // 서비스 워커가 화면 파일을 모두 저장한 뒤에 비행기 모드로 바꿉니다.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.getByText('만든 제목').first().waitFor();
  await setAirplaneMode(true);
  await page.reload();
  await page.getByText('만든 제목').first().click();
  await answered(page, '오늘 일정 정리해 줘');
  const before = pc.runner.requests.length;
  await sendText(page, '끊긴 동안 쓴 글');
  // 연결되지 않은 채 폰에만 저장됐습니다.
  await page.getByRole('region', { name: '대화' }).getByText('끊긴 동안 쓴 글').waitFor();
  await savedInOutbox(page);
  expect(pc.runner.requests.length).toBe(before);
  await shot(page, '4-offline');
  await page.reload();
  await setAirplaneMode(false);
  await page.getByText('만든 제목').first().click();
  await answered(page, '끊긴 동안 쓴 글');
  expect(pc.runner.requests.length - before).toBe(1);
  expect(violations).toEqual([]);
});

it('연동의 승인 화면을 새 창으로 열고, 돌아오면 다시 누르지 않아도 연결됩니다', async () => {
  const page = await openPage();
  await context?.route('https://claude.ai/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Claude</title>' }),
  );
  await pair(page);
  await page.getByRole('button', { name: '연동', exact: true }).click();
  await page.getByRole('tab', { name: '전체' }).click();
  await page.getByRole('button', { name: /^문서/ }).click();
  await page.getByRole('button', { name: '폰에서 연결' }).click();
  await page.getByText('so***@example.com').waitFor();
  await shot(page, '5-connector-approval');

  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: '승인 화면 열기' }).click();
  expect((await popup).url()).toBe(APPROVAL_LINK);
  await (await popup).close();
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await comeBack();
  await page.getByText('찾지 못했어요').waitFor();
  await shot(page, '5-connector-missing');
  pc.claudeAccount.isApproved = true;
  await comeBack();
  await page.getByRole('button', { name: '연결 시험' }).waitFor();
  await shot(page, '5-connector-connected');
});

it('저장소에서 기기 키를 평문으로 읽을 수 없고, 저장 공간이 지워지면 다시 연결하라고 합니다', async () => {
  const page = await openPage();
  await pair(page);
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done, fail) => {
      const request = indexedDB.open('tethercat-vault');
      request.addEventListener('success', () => done(request.result));
      request.addEventListener('error', () => fail(new Error('열지 못했습니다.')));
    });
    const value = await new Promise<unknown>((done) => {
      const request = db.transaction('sealed').objectStore('sealed').get('pairing');
      request.addEventListener('success', () => done(request.result));
    });
    if (
      !(value instanceof Object) ||
      !('key' in value && value.key instanceof CryptoKey) ||
      !('data' in value && value.data instanceof ArrayBuffer)
    ) {
      throw new Error('저장된 형식이 예상과 다릅니다.');
    }
    const exported = await crypto.subtle.exportKey('raw', value.key).then(
      () => true,
      () => false,
    );
    const text = new TextDecoder('latin1').decode(value.data);
    await new Promise<void>((done) => {
      const transaction = db.transaction('sealed', 'readwrite');
      transaction.objectStore('sealed').clear();
      transaction.addEventListener('complete', () => done());
    });
    db.close();
    return {
      exported,
      extractable: value.key.extractable,
      hasPlainText: text.includes('secretKey'),
    };
  });
  expect(saved).toEqual({ exported: false, extractable: false, hasPlainText: false });
  await page.reload();
  await page.getByText('저장된 연결 정보를 읽을 수 없습니다').waitFor();
});

it('아이폰에서는 로그인 값 입력이 꺼져 있고 설정에서 켤 수 있습니다', async () => {
  const page = await openPage();
  await pair(page);
  await page.getByRole('button', { name: '설정' }).click();
  const toggle = page.getByRole('switch', { name: '이 폰에서 로그인 값 입력' });
  expect(await toggle.getAttribute('aria-checked')).toBe('false');
  await shot(page, '5-settings');
  await toggle.click();
  await page.reload();
  await page.getByRole('button', { name: '설정' }).click();
  expect(await toggle.getAttribute('aria-checked')).toBe('true');
});

it('내 정보를 등록하고 고치고 지우며, PC를 다시 켜도 남고 아이폰에는 저장하지 않습니다', async () => {
  const page = await openPage();
  await pair(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const open = async () => {
    await button('설정').click();
    await button('내 정보').click();
  };
  const fill = async (name: string, value: string) => {
    await button(name).click();
    await page.getByRole('textbox', { name }).fill(value);
    await button('저장').click();
  };
  await open();
  await fill('이름', '홍길동');
  await fill('전화번호', '010-9999-0000');
  await fill('생년월일', '19900517');
  await page.getByText('1990년 ••월 ••일').waitFor();
  await fill('전화번호', '010-1234-5678');
  await page.getByText('010-••••-5678').waitFor();
  await shot(page, '8-my-info');

  await pc.stop();
  pc = await startPc(installation);
  await page.reload();
  await open();
  await page.getByText('010-••••-5678').waitFor({ timeout: 20_000 });
  await page.getByText('홍길동').waitFor();
  const saved = await page.evaluate(async () => {
    const rows: unknown[] = [Object.entries(localStorage), Object.entries(sessionStorage)];
    for (const { name = '' } of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((done) => {
        const request = indexedDB.open(name);
        request.addEventListener('success', () => done(request.result));
      });
      for (const store of db.objectStoreNames) {
        const request = db.transaction(store).objectStore(store).getAll();
        rows.push(
          await new Promise((done) => {
            request.addEventListener('success', () => done(request.result));
          }),
        );
      }
      db.close();
    }
    return JSON.stringify(rows);
  });
  // 저장소를 실제로 읽었는지 함께 봅니다.
  expect(saved.length).toBeGreaterThan(100);
  // 무작위 ID와 시각에는 같은 숫자가 우연히 들어갈 수 있습니다.
  const contents = saved.replaceAll(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\b\d{13}\b/g, '');
  expect(contents).not.toMatch(/홍길동|12345678|1234-5678|1990/);

  await button('내 정보 모두 지우기').click();
  await button('지우기').click();
  await page.getByText('등록하지 않음').nth(2).waitFor();
  expect((await pc.myInfo.read()).values).toEqual({});
});

it('예약과 자주 쓰는 지시를 만들고 쓰며, 대화를 내보낼 수 있습니다', async () => {
  const page = await openPage();
  await pair(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('설정').click();
  await shot(page, '9-settings-automation');
  await button('예약').click();
  await shot(page, '9-schedules-empty');
  await button('예약 만들기').first().click();
  await page.getByRole('textbox', { name: '이름' }).fill('주간 보고');
  await page.getByRole('textbox', { name: '할 일' }).fill('이번 주에 한 일을 정리해 줘');
  await page.getByRole('combobox', { name: '반복' }).click();
  await page.getByRole('option', { name: '매주' }).click();
  await button('금요일').click();
  await page.getByLabel('시각').fill('17:30');
  await shot(page, '9-schedule-form');
  await page.getByText(/다음 실행/).scrollIntoViewIfNeeded();
  await shot(page, '9-schedule-forecast');
  await button('저장').click();
  await button('주간 보고').click();
  await button('지금 실행').click();
  await button('결과 채팅 열기').waitFor();
  await shot(page, '9-schedule');
  await button('실행 기록').click();
  await page.getByText('직접 실행').waitFor();
  await shot(page, '9-schedule-history');
  await button('닫기').click();
  await shot(page, '9-schedules');
  await button('주간 보고').click();
  await button('결과 채팅 열기').click();
  await answered(page, '이번 주에 한 일을 정리해 줘');
  await page.getByText('예약한 작업').waitFor();
  await shot(page, '9-schedule-result');
  await button('더 보기').click();
  await button('대화 내보내기').click();
  await button('저장하거나 공유').waitFor();
  await shot(page, '9-export');
  await button('닫기').click();
  await button('뒤로').click();
  await button('예약 닫기').click();

  await button('자주 쓰는 지시').click();
  await button('지시 만들기').first().click();
  await page.getByRole('textbox', { name: '이름' }).fill('날씨');
  await page.getByRole('textbox', { name: '내용' }).fill('{도시} 날씨 알려 줘');
  await shot(page, '9-template-form');
  await button('저장').click();
  await button('날씨').waitFor();
  await button('자주 쓰는 지시 닫기').click();
  await button('채팅').click();
  await button('새 채팅').first().click();
  await button('파일 첨부').click();
  await shot(page, '9-attach');
  await button('자주 쓰는 지시').click();
  await button('날씨').click();
  await page.getByRole('textbox', { name: '도시' }).fill('부산');
  await shot(page, '9-template-blanks');
  await button('입력창에 넣기').click();
  await button('보내기').click();
  await answered(page, '부산 날씨 알려 줘');
  expect(pc.store.templates.list()).toMatchObject([{ name: '날씨' }]);
  expect(pc.store.schedules.list()).toMatchObject([
    { name: '주간 보고', timing: { kind: 'weekly', days: [1, 5], time: 1050 } },
  ]);
});

it('PC를 더해 바꿔 쓰고, 알림을 누르면 보낸 PC의 방이 열리고, 하나를 지워도 다른 하나는 남습니다', async () => {
  const secondInstallation = await installPc(relayUrl);
  const second = await startPc(secondInstallation);
  try {
    const page = await openPage();
    const button = (name: string | RegExp) => page.getByRole('button', { name });
    await pair(page);
    await button('새 채팅').first().click();
    await sendText(page, '집에서 할 일');
    await answered(page, '집에서 할 일');
    await button('뒤로').click();
    await button('설정').click();
    await shot(page, '10-one-pc-settings');
    await button('다른 PC 연결').click();
    await shot(page, '10-add-pc');
    await pair(page, second);
    await page.getByRole('textbox', { name: 'PC 이름' }).fill('맥북');
    await shot(page, '10-name-pc');
    await button('저장하고 시작').click();
    await button(/^맥북.*PC 바꾸기/).waitFor();
    await button('채팅').first().click();
    await button('새 채팅').first().click();
    await page.getByText('폰에서 적으면 ‘맥북’에서 작업합니다.').waitFor();
    await sendText(page, '맥북에서 할 일');
    await answered(page, '맥북에서 할 일');
    await shot(page, '10-second-chat');
    await button('뒤로').click();
    await shot(page, '10-switcher');
    await button(/PC 바꾸기/).click();
    await shot(page, '10-choose');
    await page.getByRole('dialog').getByRole('button', { name: '시험 PC' }).click();
    await button(/^시험 PC.*PC 바꾸기/).waitFor();

    // 앱을 닫은 뒤 두 번째 PC가 보낸 알림을 누릅니다.
    const [room] = second.store.rooms.list();
    if (!room) throw new Error('방이 없습니다.');
    const started = second.store.rooms
      .eventsAfter(room.id, 0, 100)
      .find(({ type }) => type === 'run.started');
    if (started?.type !== 'run.started') throw new Error('작업이 없습니다.');
    const pcId = second.identity.deviceId;
    await page.goto(`${webAppUrl}?notification=${started.runId}&pc=${pcId}`);
    await answered(page, '맥북에서 할 일');
    expect(new URL(page.url()).search).toBe('');
    expect(pc.store.rooms.list().map(({ id }) => id)).not.toContain(room.id);

    await button('뒤로').click();
    await button(/^맥북.*PC 바꾸기/).click();
    await button(/^PC 관리/).click();
    await page
      .getByRole('list', { name: '등록한 PC' })
      .getByRole('button', { name: '맥북' })
      .last()
      .click();
    await shot(page, '10-pc-sheet');
    await button('이 폰에서 연결 지우기').click();
    await shot(page, '10-remove');
    await button('지우기').last().click();
    const stores = () =>
      page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name));
    await expect.poll(stores).toHaveLength(2);
    expect(await stores()).toEqual(
      expect.arrayContaining([`tethercat-${pc.identity.deviceId}`, 'tethercat-vault']),
    );
    await button('뒤로').click();
    await page.getByText('만든 제목').first().waitFor();
    expect(await button(/PC 바꾸기/).count()).toBe(0);
  } finally {
    await second.stop();
    rmSync(secondInstallation.root, { recursive: true, force: true });
  }
});

it('다른 출처의 스크립트를 실행하지 않습니다', async () => {
  const page = await openPage();
  const outcome = await page.evaluate(
    () =>
      new Promise<string>((done) => {
        const script = document.createElement('script');
        script.src = 'https://example.com/x.js';
        // zod는 켤 때 `eval`을 쓸 수 있는지 한 번 시험해 다른 위반도 생깁니다.
        document.addEventListener('securitypolicyviolation', (event) => {
          if (event.blockedURI.startsWith('https://example.com')) done(event.effectiveDirective);
        });
        script.addEventListener('load', () => done('loaded'));
        document.head.append(script);
      }),
  );
  expect(outcome).toBe('script-src-elem');
});

it.each([
  { name: '1-add-to-home', userAgent: '', heading: '테더캣을 홈 화면에 추가해 주세요' },
  {
    name: '6-in-app-browser',
    userAgent: `${devices['iPhone 15'].userAgent} KAKAOTALK 26.1.0`,
    heading: 'Safari에서 열어 주세요',
  },
])('홈 화면의 앱이 아니면 연결 화면 대신 안내를 보여 줍니다 ($name)', async (visit) => {
  const page = await openPage({ installed: false, userAgent: visit.userAgent });
  await page.getByRole('heading', { name: visit.heading, exact: true }).waitFor();
  expect(await page.getByRole('button', { name: 'QR 스캔' }).count()).toBe(0);
  await shot(page, visit.name);
});

it('안드로이드에서 열면 PC의 QR로 받으라고 안내합니다', async () => {
  const android = 'Mozilla/5.0 (Linux; Android 17; SM-F741N) AppleWebKit/537.36 Chrome/159.0.0.0';
  const page = await openPage({ installed: false, userAgent: android });
  await page.getByRole('heading', { name: '테더캣', exact: true }).waitFor();
  await page.getByText(/나온 QR을 폰의 기본/).waitFor();
  expect(await page.getByRole('button').count()).toBe(0);
  await shot(page, '7-android-download');
});

it('설치 안내에서 고른 영어가 홈 화면의 앱으로 이어지고, 설정에서 한국어로 되돌립니다', async () => {
  const page = await openPage({ installed: false });
  const manifest = () => page.locator('link[rel="manifest"]').getAttribute('href');
  expect(await manifest()).toBe('/manifest.webmanifest');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('heading', { name: 'Add TetherCat to your Home Screen' }).waitFor();
  const chosen = await manifest();
  const installed = await (await page.request.get(new URL(chosen ?? '', webAppUrl).href)).text();
  const startUrl = /"start_url":"([^"]+)"/.exec(installed)?.[1];
  expect(startUrl).toBe('/?lang=en');
  await context?.close();

  // 홈 화면의 앱은 Safari와 저장소가 달라 시작 주소만 이어받습니다.
  const app = await openPage({ path: startUrl ?? '' });
  await app.getByRole('heading', { name: 'Connect to your PC' }).waitFor();
  await app.goto(webAppUrl);
  await app.getByRole('heading', { name: 'Connect to your PC' }).waitFor();
  expect(await app.evaluate(() => document.documentElement.lang)).toBe('en');
  // 파일을 나눠 빌드해도 불러올 때 정해지는 문구까지 모두 영어여야 합니다.
  const visible = (await app.locator('body').innerText()).replace('한국어', '');
  expect(visible).not.toMatch(/[가-힣]/);
  await shot(app, '9-english');
  await app.getByRole('button', { name: '한국어' }).click();
  await app.getByText('PC와 연결해 주세요').waitFor();
});
