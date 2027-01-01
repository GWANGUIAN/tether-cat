import { win32 } from 'node:path';
import { visibleText } from '@tethercat/core';
import type { StepKind } from '@tethercat/protocol';
import { z } from 'zod';
import type { Shell } from '../commands/classify-command.js';
import { inspectCommand } from './inspect-command.js';
import type { CallContext, InspectedCall } from './inspected-call.js';
import { inspectEdit, inspectWrite } from './inspect-edit.js';
import { t } from '../messages/index.js';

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
  title: t('runner.view-files'),
  preview: noPreview,
  input,
});

const planning: Omit<BuiltinTool, 'label'> = {
  kind: 'other',
  isReadOnly: true,
  inspect: async (input) => reading(z.looseObject({}).parse(input), true),
};
/** 과정에 보일 명령의 길이입니다. */
const MAX_COMMAND_LENGTH = 120;
const commandOf = z.looseObject({ command: z.string() });

/** 묻지 않고 실행한 명령도 무엇이었는지 나중에 볼 수 있게 합니다. */
function commandLabel(input: unknown): string {
  const parsed = commandOf.safeParse(input);
  if (!parsed.success) return t('runner.running-command');
  const line = visibleText(parsed.data.command.trim().replaceAll(/\s+/g, ' '));
  const isLong = line.length > MAX_COMMAND_LENGTH;
  return t('runner.running-this-command', {
    command: isLong ? `${line.slice(0, MAX_COMMAND_LENGTH)}…` : line,
  });
}

const commandTool = (shell: Shell): BuiltinTool => ({
  kind: 'command',
  isReadOnly: false,
  label: commandLabel,
  inspect: (input, context) => inspectCommand(shell, input, context),
});

/** 켜 둔 SDK 도구입니다. 여기 없는 도구는 모두 `unknown`으로 승인을 받습니다. */
const builtinTools: Readonly<Record<string, BuiltinTool>> = {
  Read: {
    kind: 'file',
    isReadOnly: true,
    label: fileLabel((name) => t('runner.reading-name', { name }), t('runner.reading-file')),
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
    label: () => t('runner.looking-for-files'),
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
    label: () => t('runner.searching-file-contents'),
    inspect: async (raw, { files }) => {
      const input = grepInput.parse(raw);
      const path = await files.resolvePath(input.path ?? '.');
      return reading({ ...input, ...(path !== undefined && { path }) }, path !== undefined);
    },
  },
  Edit: {
    kind: 'file',
    isReadOnly: false,
    label: fileLabel((name) => t('runner.editing-name', { name }), t('runner.editing-file')),
    inspect: inspectEdit,
  },
  Write: {
    kind: 'file',
    isReadOnly: false,
    label: fileLabel((name) => t('runner.writing-name', { name }), t('runner.writing-file')),
    inspect: inspectWrite,
  },
  Bash: commandTool('bash'),
  // Git Bash가 없는 PC에서는 SDK가 Bash 대신 이 도구를 켭니다.
  PowerShell: commandTool('powershell'),
  [TASK_CREATE]: { ...planning, label: () => t('runner.updating-to-do-list') },
  [TASK_UPDATE]: { ...planning, label: () => t('runner.updating-to-do-list') },
  // 답은 `canUseTool`에서 받습니다(ask-user-question.ts).
  [ASK_USER_QUESTION]: {
    ...planning,
    label: () => t('runner.preparing-question'),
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
