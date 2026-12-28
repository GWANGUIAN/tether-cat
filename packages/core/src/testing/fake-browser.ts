import { z } from 'zod';
import { defineAgentTool } from '../agent/agent-tool.js';
import type { BrowserPort } from '../ports/browser.js';

/**
 * 화면 없이 로그인 값 입력과 화면 보기를 시험하는 브라우저입니다. 도구는 `browser_login` 하나이며
 * 받은 값은 `received`에만 남깁니다.
 */
export class FakeBrowser implements BrowserPort {
  readonly received: Record<string, string>[] = [];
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
      ],
      capture: async () => this.screen,
      close: async () => {
        this.openCount--;
      },
    };
  };
}
