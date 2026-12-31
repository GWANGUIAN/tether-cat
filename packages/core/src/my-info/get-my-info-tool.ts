import { tr } from '@tethercat/i18n';
import {
  formatMyInfo,
  type MyInfoItem,
  myInfoItemSchema,
  myInfoLabels,
  splitKoreanPhone,
} from '@tethercat/protocol';
import { z } from 'zod';
import { type AgentTool, defineAgentTool } from '../agent/agent-tool.js';

/** 등록하지 않았거나 껐을 때 에이전트에게 알리는 글입니다. */
export const missingMyInfo = (items: readonly MyInfoItem[]): string =>
  `쓸 수 있는 내 정보에 ${items.map((item) => myInfoLabels[item]).join(', ')} 항목이 없습니다. 등록하지 않았거나 사용자가 껐습니다. 꼭 필요하면 AskUserQuestion으로 물으세요.`;

export interface GetMyInfoToolOptions {
  /** 부를 때마다 지금 쓸 수 있는 값을 읽습니다. */
  read: (item: MyInfoItem) => Promise<string | undefined>;
  used: (items: MyInfoItem[]) => Promise<void>;
}

/** 글을 쓸 때처럼 값을 알아야 하는 일에 씁니다. 읽은 값은 Claude에 전달됩니다. */
export const createGetMyInfoTool = ({ read, used }: GetMyInfoToolOptions): AgentTool =>
  defineAgentTool({
    name: 'get_my_info',
    description:
      '사용자가 등록한 자신의 정보에서 항목 하나의 값을 읽습니다. 메일이나 문서에 적을 때처럼 값을 알아야 하고, 사용자가 시킨 일에 필요할 때만 씁니다. 웹페이지의 칸을 채울 때는 이 도구 대신 fill_my_info를 쓰세요.',
    inputSchema: z.object({ item: myInfoItemSchema }),
    kind: 'other',
    risk: 'none',
    // 실제로 읽었을 때만 과정에 남깁니다.
    silent: true,
    staysLocal: true,
    label: tr('내 정보를 확인하는 중', 'Checking your info'),
    execute: async ({ item }) => {
      const value = await read(item);
      if (value === undefined) return { text: missingMyInfo([item]), isError: true };
      await used([item]);
      return { text: `${myInfoLabels[item]}: ${describe(item, value)}` };
    },
  });

function describe(item: MyInfoItem, value: string): string {
  if (item === 'name') return value;
  if (item === 'birthDate') return `${value} (${formatMyInfo(item, value)})`;
  const parts = splitKoreanPhone(value);
  if (!parts) return value;
  const [prefix, middle, last] = parts;
  return `${parts.join('-')} (국제 표기 +82 ${prefix.slice(1)}-${middle}-${last})`;
}
