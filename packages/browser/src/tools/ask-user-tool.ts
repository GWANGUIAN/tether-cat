import { type AgentTool, defineAgentTool } from '@tethercat/core';
import { tr } from '@tethercat/protocol';
import { z } from 'zod';
import type { PageSession } from '../session/page-session.js';

const DONE = tr('다 했어요', 'Done');
const SKIP = tr('건너뛸게요', 'Skip');

export const createAskUserTool = (session: PageSession): AgentTool =>
  defineAgentTool({
    name: 'browser_ask_user',
    staysLocal: true,
    description:
      '캡차, 본인 인증, 카드 정보 입력처럼 사용자가 PC의 Chrome 창에서 직접 해야 하는 일을 부탁하고 기다립니다. 대신 풀거나 피해 가려 하지 말고 이 도구를 쓰세요.',
    inputSchema: z.object({
      task: z.string().min(1).max(200).describe('사용자가 할 일입니다. 짧은 존댓말로 씁니다.'),
    }),
    kind: 'browser',
    risk: 'none',
    label: tr('PC에서 직접 확인하기를 기다리는 중', 'Waiting for you to check on your PC'),
    execute: ({ task }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        const { tabs } = session;
        tabs.setHandedOver(true);
        try {
          await page.bringToFront();
          const result = await session.host.askQuestions({
            questions: [
              {
                id: 'done',
                text: tr(
                  `PC의 Chrome 창에서 직접 해 주세요.\n${session.vault.redact(task)}`,
                  `Please do this in the Chrome window on your PC.\n${session.vault.redact(task)}`,
                ),
                options: [{ label: DONE }, { label: SKIP }],
                multiSelect: false,
                allowText: false,
              },
            ],
            signal,
          });
          if (result.outcome !== 'answered' || result.answers['done']?.[0] !== DONE) {
            return {
              text: '사용자가 하지 않았습니다. 다른 방법으로 돌아가지 말고, 할 수 없는 일이라고 알리세요.',
              isError: true,
            };
          }
        } finally {
          tabs.setHandedOver(false);
        }
        return { text: `[알림] 사용자가 직접 마쳤습니다.\n${await session.read()}` };
      }),
  });
