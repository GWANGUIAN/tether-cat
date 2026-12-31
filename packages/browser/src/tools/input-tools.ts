import { type AgentTool, defineAgentTool, type InspectedToolCall } from '@tethercat/core';
import { tr } from '@tethercat/protocol';
import type { ElementHandle, Page } from 'playwright-core';
import { z } from 'zod';
import { attempt, browserError } from '../browser-error.js';
import { describeTarget } from '../page/describe-target.js';
import { markSensitiveFields, unmarkMyInfo } from '../page/sensitive-fields.js';
import type { PageSession } from '../session/page-session.js';
import { hostOf, shortName } from './facts.js';
import { checkPlace, hostOfElement } from './place.js';
import { refSchema } from './ref.js';

const ACTION = { approved: 'none', canSubmit: false } as const;

interface Input {
  session: PageSession;
  signal: AbortSignal;
  ref: string;
  title: string;
  value: string;
  write: (page: Page, element: ElementHandle) => Promise<string>;
}

/**
 * 입력은 묻지 않지만, 등록한 내 정보가 들어 있으면 `authorize`가 승인을 받습니다. 그때 어느 사이트의
 * 어느 칸인지 보여 주고, 기다리는 동안 다른 곳으로 옮겨 갔으면 넣지 않습니다.
 */
const inspectInput = (input: Input): Promise<InspectedToolCall> =>
  input.session.run(input.signal, async () => {
    const { session, signal, ref, title, value, write } = input;
    const page = await session.page();
    const element = await session.find(page, ref);
    const place = { page, topHost: hostOf(page.url()), host: await hostOfElement(element) };
    const { target } = await describeTarget(element, 'focus');
    return {
      risk: 'none',
      title,
      preview: () => ({
        facts: [
          { label: tr('사이트', 'Site'), value: place.host },
          {
            label: tr('칸', 'Field'),
            value:
              shortName(session.vault.redact(target.name)) || tr('이름 없는 칸', 'Unnamed field'),
          },
        ],
        body: session.vault.redact(value),
      }),
      execute: () =>
        session.run(signal, async () => {
          await checkPlace(session, place, element);
          return { text: await write(page, element) };
        }),
    };
  });

export const createInputTools = (session: PageSession): AgentTool[] => [
  defineAgentTool({
    name: 'browser_type',
    description:
      '입력 칸의 내용을 바꿉니다. 원래 내용은 지워집니다. 비밀번호, 인증번호, 카드 정보는 입력할 수 없습니다.',
    inputSchema: z.object({ ref: refSchema, text: z.string().max(50_000) }),
    kind: 'browser',
    label: tr('내용을 입력하는 중', 'Typing'),
    inspect: ({ ref, text: value }, { signal }) =>
      inspectInput({
        session,
        signal,
        ref,
        value,
        title: tr('칸에 내용 입력', 'Type into a field'),
        write: async (page, found) => {
          await markSensitiveFields(page, session.vault);
          const { target, element } = await describeTarget(found, 'focus');
          if (target.isPayment) {
            throw browserError(
              '결제 정보는 입력하지 않습니다. browser_ask_user로 사용자가 PC에서 직접 입력하게 하세요.',
              'PERMISSION_DENIED',
            );
          }
          if (target.isSensitive) {
            throw browserError(
              '비밀번호나 인증번호 칸에는 직접 입력할 수 없습니다. browser_request_login을 쓰세요.',
              'PERMISSION_DENIED',
            );
          }
          if (target.kind !== 'field' || target.isFile) {
            throw browserError('글을 입력하는 칸이 아닙니다.');
          }
          return session.act(page, ACTION, undefined, async () => {
            await attempt(
              element.fill(value),
              '이 칸에는 입력할 수 없습니다. 형식이나 상태를 확인하세요.',
            );
            await unmarkMyInfo(element);
          });
        },
      }),
  }),
  defineAgentTool({
    name: 'browser_select',
    description: '고르는 목록(combobox)에서 보이는 이름으로 항목을 고릅니다.',
    inputSchema: z.object({ ref: refSchema, options: z.array(z.string()).min(1).max(50) }),
    kind: 'browser',
    label: tr('목록에서 고르는 중', 'Choosing from a list'),
    inspect: ({ ref, options }, { signal }) =>
      inspectInput({
        session,
        signal,
        ref,
        value: options.join('\n'),
        title: tr('목록에서 고르기', 'Choose from a list'),
        write: (page, element) =>
          session.act(page, ACTION, undefined, async () => {
            await attempt(
              element.selectOption(
                options.map((label) => ({ label })),
                { timeout: 5_000 },
              ),
              '고를 수 없는 항목입니다. 기본 목록이 아니면 browser_click으로 고르세요.',
            );
            await unmarkMyInfo(element);
          }),
      }),
  }),
];
