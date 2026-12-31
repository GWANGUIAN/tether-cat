import { type AgentTool, defineAgentTool } from '@tethercat/core';
import { tr } from '@tethercat/protocol';
import type { Page } from 'playwright-core';
import { z } from 'zod';
import { attempt, browserError } from '../browser-error.js';
import { type AddressPolicy, checkDocument } from '../policy/address.js';
import { classifyUrl } from '../policy/classify-risk.js';
import type { PageSession } from '../session/page-session.js';
import { PROBLEM_TEXT } from '../session/tabs.js';
import { hostOf } from './facts.js';

/** `http`로 적은 주소도 안전한 연결로 엽니다. 이 PC의 테스트 사이트는 그대로 둡니다. */
export function normalizeUrl(text: string): string {
  const url =
    /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[\w.-]+:\d+/.test(text) ? text : `https://${text}`;
  return URL.canParse(url) ? new URL(url).href : url;
}

const upgrade = (url: string, trusted: readonly string[]) =>
  url.startsWith('http:') && !trusted.includes(new URL(url).origin)
    ? url.replace(/^http:/, 'https:')
    : url;

const NONE = { approved: 'none', canSubmit: false } as const;

export const createPageTools = (session: PageSession, policy: () => AddressPolicy): AgentTool[] => [
  defineAgentTool({
    name: 'browser_open',
    description:
      '웹페이지를 엽니다. https 사이트만 열 수 있습니다. 연 페이지의 내용과 요소마다의 ref를 돌려줍니다.',
    inputSchema: z.object({
      url: z.string().min(1).max(4_000),
      newTab: z.boolean().optional().describe('지금 탭을 두고 새 탭에 엽니다.'),
    }),
    kind: 'browser',
    // 주소에 토큰이 들어 있을 수 있어 사이트 이름만 남깁니다.
    label: ({ url }) =>
      tr(`${hostOf(normalizeUrl(url))} 여는 중`, `Opening ${hostOf(normalizeUrl(url))}`),
    inspect: async ({ url: text, newTab = false }, { signal }) => {
      const url = upgrade(normalizeUrl(text), policy().trustedOrigins);
      const problem = checkDocument(url, policy(), true);
      if (problem) throw browserError(PROBLEM_TEXT[problem], 'PERMISSION_DENIED');
      await session.refreshMyInfo();
      return {
        risk: classifyUrl(url) === 'unknown' ? 'none' : classifyUrl(url),
        title: tr('이 주소를 열까요?', 'Open this address?'),
        preview: () => ({
          facts: [{ label: tr('주소', 'Address'), value: session.vault.redact(url) }],
        }),
        execute: () =>
          session.run(signal, async () => {
            const tabs = await session.openTabs(signal);
            const page = newTab || !tabs.current ? await tabs.create() : tabs.current;
            // 주소는 이미 `authorize`가 확인했습니다.
            const action = { ...NONE, mayCarryMyInfo: true };
            const content = await session.act(page, action, undefined, async () => {
              // 막은 주소면 이유가 알림에 남고, 다른 오류는 화면을 확인할 때 알 수 있습니다.
              await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(async () => {
                const [reason] = tabs.takeNotes();
                await tabs.verify(page);
                throw browserError(reason ?? '페이지를 열지 못했습니다. 주소를 확인하세요.');
              });
            });
            return { text: content };
          }),
      };
    },
  }),
  defineAgentTool({
    name: 'browser_read',
    description:
      '지금 화면을 글로 읽습니다. 요소마다 붙은 ref를 다른 도구에 씁니다. 비밀번호 같은 민감한 칸의 값은 가려집니다.',
    inputSchema: z.object({}),
    kind: 'browser',
    risk: 'none',
    label: tr('화면을 읽는 중', 'Reading the page'),
    execute: (_, { signal }) => session.run(signal, async () => ({ text: await session.read() })),
  }),
  defineAgentTool({
    name: 'browser_back',
    description: '이전 페이지로 돌아갑니다.',
    inputSchema: z.object({}),
    kind: 'browser',
    risk: 'none',
    label: tr('이전 페이지로 돌아가는 중', 'Going back'),
    execute: (_, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        const text = await session.act(page, NONE, undefined, async () => {
          await page.goBack({ waitUntil: 'domcontentloaded' });
        });
        return { text };
      }),
  }),
  defineAgentTool({
    name: 'browser_scroll',
    description:
      '화면을 위아래로 움직입니다. browser_read는 화면 밖의 내용도 읽으므로, 내려야 더 불러오는 페이지에서만 쓰세요.',
    inputSchema: z.object({ direction: z.enum(['up', 'down']) }),
    kind: 'browser',
    risk: 'none',
    label: tr('화면을 움직이는 중', 'Scrolling'),
    execute: ({ direction }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        const text = await session.act(page, NONE, undefined, async () => {
          await page.mouse.move(600, 425);
          await page.mouse.wheel(0, direction === 'down' ? 700 : -700);
        });
        return { text };
      }),
  }),
  defineAgentTool({
    name: 'browser_wait',
    description: '페이지가 바뀌기를 기다립니다. text를 주면 그 글이 보일 때까지 기다립니다.',
    inputSchema: z.object({
      seconds: z.number().min(1).max(30),
      text: z.string().min(1).max(200).optional(),
    }),
    kind: 'browser',
    risk: 'none',
    label: tr('페이지를 기다리는 중', 'Waiting for the page'),
    execute: ({ seconds, text }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        if (text === undefined) await page.waitForTimeout(seconds * 1_000);
        else {
          await attempt(
            page
              .getByText(text)
              .first()
              .waitFor({ timeout: seconds * 1_000 }),
            '기다린 글이 나타나지 않았습니다. browser_read로 화면을 확인하세요.',
          );
        }
        return { text: await session.read() };
      }),
  }),
  defineAgentTool({
    name: 'browser_tabs',
    description: '연 탭을 봅니다. action으로 다른 탭으로 옮기거나 닫습니다.',
    inputSchema: z.object({
      action: z.enum(['list', 'select', 'close']),
      index: z.number().int().min(0).optional().describe('목록에 있는 번호입니다.'),
    }),
    kind: 'browser',
    risk: 'none',
    label: tr('탭을 확인하는 중', 'Checking tabs'),
    execute: ({ action, index }, { signal }) =>
      session.run(signal, async () => {
        const { tabs } = session;
        if (action !== 'list') {
          const page = index === undefined ? undefined : tabs.pages[index];
          if (!page) throw browserError('그 번호의 탭이 없습니다.', 'NOT_FOUND');
          if (action === 'select') {
            tabs.select(page);
            return { text: await session.read() };
          }
          await page.close();
        }
        const lines = await Promise.all(
          tabs.pages.map((page, i) => describeTab(page, i, page === tabs.current)),
        );
        return { text: session.vault.redact(lines.join('\n') || '열린 탭이 없습니다.') };
      }),
  }),
  defineAgentTool({
    name: 'browser_screenshot',
    staysLocal: true,
    description:
      '지금 화면을 찍어 사용자의 대화에 보여 줍니다. 그림은 사용자만 봅니다. 화면을 이해하려면 browser_read를 쓰세요.',
    inputSchema: z.object({ description: z.string().min(1).max(100).describe('사진 설명') }),
    kind: 'browser',
    risk: 'none',
    label: tr('화면을 찍는 중', 'Taking a screenshot'),
    execute: ({ description }, { signal }) =>
      session.run(signal, async () => {
        const image = await session.screenshot(await session.page());
        await session.host.showImage(image, session.vault.redact(description));
        return { text: '사용자의 대화에 화면을 보여 주었습니다.' };
      }),
  }),
];

const describeTab = async (page: Page, index: number, isCurrent: boolean) =>
  `${index}: ${isCurrent ? '(지금) ' : ''}${hostOf(page.url())} ${(await page.title()).slice(0, 100)}`;
