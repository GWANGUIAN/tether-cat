import { MY_INFO_ITEMS, type MyInfoItem, myInfoItemSchema } from '@tethercat/protocol';
import { z } from 'zod';
import { defineAgentTool } from '../agent/agent-tool.js';
import type { BrowserHost, BrowserPort } from '../ports/browser.js';

/**
 * 화면 없이 로그인 값과 내 정보 입력, 화면 보기를 시험하는 브라우저입니다. 받은 값은 `received`와
 * `filled`에만 남깁니다.
 */
export class FakeBrowser implements BrowserPort {
  readonly received: Record<string, string>[] = [];
  readonly filled: { site: string; item: MyInfoItem; value: string }[] = [];
  screen: Uint8Array | undefined;
  openCount = 0;

  isAvailable = () => true;

  open: BrowserPort['open'] = (host) => {
    this.openCount++;
    return {
      tools: [
        defineAgentTool({
          name: 'browser_login',
          description: '로그인합니다.',
          inputSchema: z.object({}),
          kind: 'browser',
          risk: 'none',
          label: '로그인하는 중',
          execute: async (_, { signal }) => {
            const result = await host.requestSecrets({
              host: 'example.test',
              reason: '로그인',
              fields: [
                { name: 'field1', label: '아이디', kind: 'text' },
                { name: 'field2', label: '비밀번호', kind: 'password' },
              ],
              signal,
            });
            if (result.outcome === 'submitted') this.received.push(result.values);
            return { text: result.outcome, isError: result.outcome !== 'submitted' };
          },
        }),
        ...(host.myInfo ? [this.#createFillTool(host.myInfo)] : []),
      ],
      capture: async () => this.screen,
      close: async () => {
        this.openCount--;
      },
    };
  };

  readonly #createFillTool = (myInfo: NonNullable<BrowserHost['myInfo']>) =>
    defineAgentTool({
      name: 'fill_my_info',
      description: '내 정보를 입력합니다.',
      inputSchema: z.object({ site: z.string(), items: z.array(myInfoItemSchema) }),
      kind: 'browser',
      silent: true,
      staysLocal: true,
      label: '내 정보를 입력하는 중',
      inspect: async ({ site, items }) => ({
        risk: (await myInfo.isAllowedSite(site)) ? 'none' : 'personal',
        title: '이 사이트에 내 정보를 입력할까요?',
        site,
        preview: () => ({ facts: [{ label: '사이트', value: site }] }),
        execute: async () => {
          const values = await myInfo.usable();
          const usable = MY_INFO_ITEMS.flatMap((item) => {
            const value = items.includes(item) ? values[item] : undefined;
            return value === undefined ? [] : [{ site, item, value }];
          });
          if (usable.length < items.length) return { text: '없음', isError: true };
          this.filled.push(...usable);
          await myInfo.used(items, site);
          return { text: '입력했습니다.' };
        },
      }),
    });
}
