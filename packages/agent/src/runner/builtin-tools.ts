import { win32 } from 'node:path';
import type { FileAccess } from '@tethercat/core';
import type { StepKind } from '@tethercat/protocol';
import { z } from 'zod';

/** SDK의 할 일 도구입니다. 단계가 아니라 할 일 목록으로 보여 줍니다. */
export const TASK_CREATE = 'TaskCreate';
export const TASK_UPDATE = 'TaskUpdate';
/** 사용자에게 묻는 도구입니다. 단계가 아니라 질문 카드로 보여 줍니다. */
export const ASK_USER_QUESTION = 'AskUserQuestion';

interface BuiltinTool {
  kind: StepKind;
  label(input: unknown): string;
  /** 이 입력으로 실행해도 되는지 봅니다. 형식이 다르면 거부합니다. */
  allows(input: unknown, files: FileAccess): Promise<boolean>;
}

const readInput = z.object({ file_path: z.string() });
const globInput = z.object({ pattern: z.string(), path: z.string().optional() });
const grepInput = z.object({ path: z.string().optional() });

/** 켜 둔 SDK 도구와 진행 문구입니다. 쓰기와 명령 실행은 S11에서 더합니다. */
const builtinTools: Readonly<Record<string, BuiltinTool>> = {
  Read: {
    kind: 'file',
    label: (input) => {
      const parsed = readInput.safeParse(input);
      return parsed.success
        ? `${win32.basename(parsed.data.file_path)} 파일을 읽는 중`
        : '파일을 읽는 중';
    },
    allows: async (input, files) => files.allowsPath(readInput.parse(input).file_path),
  },
  Glob: {
    kind: 'file',
    label: () => '파일을 찾는 중',
    allows: async (input, files) => {
      const { path = '.', pattern } = globInput.parse(input);
      return files.allowsPattern(path, pattern);
    },
  },
  Grep: {
    kind: 'file',
    label: () => '파일 내용을 검색하는 중',
    allows: async (input, files) => files.allowsPath(grepInput.parse(input).path ?? '.'),
  },
  [TASK_CREATE]: { kind: 'other', label: () => '할 일을 정리하는 중', allows: async () => true },
  [TASK_UPDATE]: { kind: 'other', label: () => '할 일을 정리하는 중', allows: async () => true },
  // 답은 `canUseTool`에서 받습니다(ask-user-question.ts).
  [ASK_USER_QUESTION]: {
    kind: 'other',
    label: () => '질문을 준비하는 중',
    allows: async () => true,
  },
};

export const builtinToolNames = Object.keys(builtinTools);

export function findBuiltinTool(name: string): BuiltinTool | undefined {
  return Object.hasOwn(builtinTools, name) ? builtinTools[name] : undefined;
}
