import { win32 } from 'node:path';
import { tr } from '@tethercat/i18n';
import type { StepKind } from '@tethercat/protocol';
import { z } from 'zod';
import { inspectCommand } from './inspect-command.js';
import type { CallContext, InspectedCall } from './inspected-call.js';
import { inspectEdit, inspectWrite } from './inspect-edit.js';

/** SDK의 할 일 도구입니다. 단계가 아니라 할 일 목록으로 보여 줍니다. */
export const TASK_CREATE = 'TaskCreate';
export const TASK_UPDATE = 'TaskUpdate';
/** 사용자에게 묻는 도구입니다. 단계가 아니라 질문 카드로 보여 줍니다. */
export const ASK_USER_QUESTION = 'AskUserQuestion';

interface BuiltinTool {
  kind: StepKind;
  /** 읽기만 하는 도구입니다. 읽기 전용 방에는 이런 도구만 줍니다. */
  isReadOnly: boolean;
  label(input: unknown): string;
  /** 모르는 형식의 입력이면 던집니다. 던진 호출은 거부합니다. */
  inspect(input: unknown, context: CallContext): Promise<InspectedCall>;
}

const pathInput = z.looseObject({ file_path: z.string() });
const globInput = z.looseObject({ pattern: z.string(), path: z.string().optional() });
const grepInput = z.looseObject({ path: z.string().optional() });

/** 파일 이름을 넣은 진행 문구를 만듭니다. */
const fileLabel = (withName: (name: string) => string, fallback: string) => (input: unknown) => {
  const parsed = pathInput.safeParse(input);
  return parsed.success ? withName(win32.basename(parsed.data.file_path)) : fallback;
};

const noPreview = () => ({ facts: [] });
/** 보기만 하는 호출입니다. 폴더 밖이면 거부합니다. */
const reading = (input: Record<string, unknown>, isInside: boolean): InspectedCall => ({
  risk: 'none',
  isOutsideFolder: !isInside,
  title: tr('파일 보기', 'View files'),
  preview: noPreview,
  input,
});

const planning: Omit<BuiltinTool, 'label'> = {
  kind: 'other',
  isReadOnly: true,
  inspect: async (input) => reading(z.looseObject({}).parse(input), true),
};
const command: BuiltinTool = {
  kind: 'command',
  isReadOnly: false,
  label: () => tr('명령을 실행하는 중', 'Running a command'),
  inspect: inspectCommand,
};

/** 켜 둔 SDK 도구입니다. 여기 없는 도구는 모두 `unknown`으로 승인을 받습니다. */
const builtinTools: Readonly<Record<string, BuiltinTool>> = {
  Read: {
    kind: 'file',
    isReadOnly: true,
    label: fileLabel(
      (name) => tr(`${name} 파일을 읽는 중`, `Reading ${name}`),
      tr('파일을 읽는 중', 'Reading a file'),
    ),
    inspect: async (raw, { files }) => {
      const input = pathInput.parse(raw);
      const path = await files.resolvePath(input.file_path);
      return reading(
        { ...input, ...(path !== undefined && { file_path: path }) },
        path !== undefined,
      );
    },
  },
  Glob: {
    kind: 'file',
    isReadOnly: true,
    label: () => tr('파일을 찾는 중', 'Looking for files'),
    inspect: async (raw, { files }) => {
      const input = globInput.parse(raw);
      const path = await files.resolvePath(input.path ?? '.');
      const isInside = path !== undefined && (await files.allowsPattern(path, input.pattern));
      return reading({ ...input, ...(path !== undefined && { path }) }, isInside);
    },
  },
  Grep: {
    kind: 'file',
    isReadOnly: true,
    label: () => tr('파일 내용을 검색하는 중', 'Searching file contents'),
    inspect: async (raw, { files }) => {
      const input = grepInput.parse(raw);
      const path = await files.resolvePath(input.path ?? '.');
      return reading({ ...input, ...(path !== undefined && { path }) }, path !== undefined);
    },
  },
  Edit: {
    kind: 'file',
    isReadOnly: false,
    label: fileLabel(
      (name) => tr(`${name} 파일을 고치는 중`, `Editing ${name}`),
      tr('파일을 고치는 중', 'Editing a file'),
    ),
    inspect: inspectEdit,
  },
  Write: {
    kind: 'file',
    isReadOnly: false,
    label: fileLabel(
      (name) => tr(`${name} 파일을 쓰는 중`, `Writing ${name}`),
      tr('파일을 쓰는 중', 'Writing a file'),
    ),
    inspect: inspectWrite,
  },
  Bash: command,
  // Git Bash가 없는 PC에서는 SDK가 Bash 대신 이 도구를 켭니다.
  PowerShell: command,
  [TASK_CREATE]: { ...planning, label: () => tr('할 일을 정리하는 중', 'Updating the to-do list') },
  [TASK_UPDATE]: { ...planning, label: () => tr('할 일을 정리하는 중', 'Updating the to-do list') },
  // 답은 `canUseTool`에서 받습니다(ask-user-question.ts).
  [ASK_USER_QUESTION]: {
    ...planning,
    label: () => tr('질문을 준비하는 중', 'Preparing a question'),
  },
};

/** 읽기 전용 방에는 바꾸는 도구를 아예 알려 주지 않습니다. 권한은 호출할 때마다 다시 확인합니다. */
export const builtinToolNames = (isReadOnlyRoom: boolean): string[] =>
  Object.entries(builtinTools).flatMap(([name, { isReadOnly }]) =>
    isReadOnlyRoom && !isReadOnly ? [] : [name],
  );

export function findBuiltinTool(name: string): BuiltinTool | undefined {
  return Object.hasOwn(builtinTools, name) ? builtinTools[name] : undefined;
}
