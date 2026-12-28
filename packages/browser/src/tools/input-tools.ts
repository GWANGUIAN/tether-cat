import { type AgentTool, defineAgentTool } from '@tethercat/core';
import { z } from 'zod';
import { attempt, browserError } from '../browser-error.js';
import { describeTarget } from '../page/describe-target.js';
import { markSensitiveFields } from '../page/sensitive-fields.js';
import type { PageSession } from '../session/page-session.js';
import { refSchema } from './ref.js';

const ACTION = { approved: 'none', canSubmit: false } as const;

export const createInputTools = (session: PageSession): AgentTool[] => [
  defineAgentTool({
    name: 'browser_type',
    description:
      '입력 칸의 내용을 바꿉니다. 원래 내용은 지워집니다. 비밀번호, 인증번호, 카드 정보는 입력할 수 없습니다.',
    inputSchema: z.object({ ref: refSchema, text: z.string().max(50_000) }),
    kind: 'browser',
    risk: 'none',
    label: '내용을 입력하는 중',
    execute: ({ ref, text: value }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        await markSensitiveFields(page, session.vault);
        const { target, element } = await describeTarget(await session.find(page, ref), 'focus');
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
        const text = await session.act(page, ACTION, undefined, () =>
          attempt(element.fill(value), '이 칸에는 입력할 수 없습니다. 형식이나 상태를 확인하세요.'),
        );
        return { text };
      }),
  }),
  defineAgentTool({
    name: 'browser_select',
    description: '고르는 목록(combobox)에서 보이는 이름으로 항목을 고릅니다.',
    inputSchema: z.object({ ref: refSchema, options: z.array(z.string()).min(1).max(50) }),
    kind: 'browser',
    risk: 'none',
    label: '목록에서 고르는 중',
    execute: ({ ref, options }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        const element = await session.find(page, ref);
        const text = await session.act(page, ACTION, undefined, async () => {
          await attempt(
            element.selectOption(
              options.map((label) => ({ label })),
              { timeout: 5_000 },
            ),
            '고를 수 없는 항목입니다. 기본 목록이 아니면 browser_click으로 고르세요.',
          );
        });
        return { text };
      }),
  }),
];
