import {
  type Card,
  cardDefinitions,
  type CardKind,
  type CardOf,
  type FileRef,
} from '@tethercat/protocol';
import { z } from 'zod';

export interface CardContext {
  /** 작업 폴더 안의 파일을 폰으로 보낼 수 있게 합니다. 폴더 밖이면 던집니다. */
  addFile: (path: string) => Promise<FileRef>;
}

interface CardGuide<K extends CardKind> {
  /** 언제 쓰는지와 형식입니다. 매 요청에 들어가므로 한 줄로 씁니다. */
  usage: string;
  /** 에이전트가 쓴 것을 검사해 카드로 바꿉니다. 틀리면 `ZodError`나 `AppErrorException`을 던집니다. */
  read: (input: unknown, context: CardContext) => Promise<CardOf<K>>;
}

const filesInput = z.object({ paths: z.array(z.string().min(1)).min(1).max(10) });

/** 에이전트에게 알려 주는 카드의 쓰임새입니다. */
export const cardGuides: { [K in CardKind]: CardGuide<K> } = {
  report: {
    usage:
      "여러 단계로 한 일이나 조사의 결과. {status:'success'|'partial'|'failed', title:결론 한 문장, sections:[{heading?, facts:[Fact], notes?:[문장]}]}. partial은 부탁받은 일을 다 하지 못했을 때만 씁니다. 가장 중요한 값 3~5개를 첫 section의 facts에 넣고, 덧붙일 설명은 notes에 씁니다",
    read: async (input) => cardDefinitions.report.schema.parse(input),
  },
  facts: {
    usage: '번호, 금액, 날짜처럼 확인하거나 복사할 값. {title?, facts:[Fact]}',
    read: async (input) => cardDefinitions.facts.schema.parse(input),
  },
  table: {
    usage:
      "둘 이상을 같은 기준으로 비교. {title?, columns:[{label, align?:'start'|'end'}], rows:[[칸]], highlightRow?:추천하는 행 번호(0부터)}. 비교 대상을 행으로, 열은 이름까지 3개 이하로, 칸은 15자 이내로 씁니다",
    read: async (input) => cardDefinitions.table.schema.parse(input),
  },
  notice: {
    usage:
      "놓치면 손해를 보는 주의점 하나. {tone:'info'|'warning'|'danger', title, body}. 일반적인 참고 사항에는 쓰지 않습니다",
    read: async (input) => cardDefinitions.notice.schema.parse(input),
  },
  files: {
    usage: '작업 폴더의 파일을 폰으로 보냄. {paths:[경로]}. 사용자가 파일을 달라고 했을 때 씁니다',
    read: async (input, { addFile }) => {
      const { paths } = filesInput.parse(input);
      const files: FileRef[] = [];
      for (const path of paths) files.push(await addFile(path));
      return { kind: 'files', files };
    },
  },
  links: {
    usage: '열어 볼 웹페이지. {links:[{title, url:https 주소, description?}]}',
    read: async (input) => cardDefinitions.links.schema.parse(input),
  },
  choices: {
    usage:
      '답변 끝에서 다음에 할 만한 일을 제안. {prompt, options:[{label:짧은 버튼 글, message:눌렀을 때 사용자가 보낼 말}]}. 3개 이하이며 당신이 실제로 할 수 있는 일만 넣습니다',
    read: async (input) => cardDefinitions.choices.schema.parse(input),
  },
};

export function readCard(kind: CardKind, input: unknown, context: CardContext): Promise<Card> {
  return cardGuides[kind].read(input, context);
}
