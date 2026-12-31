import { readFile, stat } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { diffFile, needsCare } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import type { Fact } from '@tethercat/protocol';
import { z } from 'zod';
import type { CallContext, InspectedCall } from './inspected-call.js';

const editInput = z.strictObject({
  file_path: z.string(),
  old_string: z.string(),
  new_string: z.string(),
  replace_all: z.boolean().optional(),
});
const writeInput = z.strictObject({ file_path: z.string(), content: z.string() });

export function inspectWrite(raw: unknown, context: CallContext): Promise<InspectedCall> {
  const input = writeInput.parse(raw);
  return inspect(input, context, () => input.content);
}

export function inspectEdit(raw: unknown, context: CallContext): Promise<InspectedCall> {
  const input = editInput.parse(raw);
  return inspect(input, context, (text) => replace(text, input));
}

/** `apply`는 바꾼 뒤의 내용입니다. 바꿀 곳을 찾지 못하면 `undefined`입니다. */
async function inspect(
  input: { file_path: string },
  { files }: CallContext,
  apply: (text: string) => string | undefined,
): Promise<InspectedCall> {
  const file = await files.resolvePath(input.file_path);
  if (file === undefined) {
    return {
      risk: 'edit',
      isOutsideFolder: true,
      title: tr('작업 폴더 밖의 파일', 'File outside the working folder'),
      preview: () => ({ facts: [] }),
      input,
    };
  }
  const path = files.relative(file);
  const before = await readTarget(file);
  const facts: Fact[] = [];
  if (before.isLinked) {
    facts.push({
      label: tr('주의', 'Warning'),
      value: tr(
        '다른 위치의 파일과 이어져 있어 함께 바뀔 수 있어요',
        'It’s linked to a file elsewhere, which may change too',
      ),
    });
  }
  return {
    risk: 'edit',
    needsCare: before.isLinked || needsCare(path),
    title: before.data
      ? tr('이 파일을 고칠까요?', 'Edit this file?')
      : tr('새 파일을 만들까요?', 'Create a new file?'),
    preview: () => {
      const text = new TextDecoder().decode(before.data).replaceAll('\r\n', '\n');
      const after = apply(text);
      if (after === undefined) {
        facts.push({
          label: tr('주의', 'Warning'),
          value: tr(
            '파일에서 바꿀 곳을 찾지 못했어요',
            'Couldn’t find the part to change in the file',
          ),
        });
      }
      const encoded = new TextEncoder().encode(after ?? text);
      return { facts, diff: diffFile({ path, before: before.data, after: encoded }) };
    },
    input: { ...input, file_path: file },
    editedFile: file,
    isStillValid: async () =>
      (await files.resolvePath(file)) === file && isDeepStrictEqual(await readTarget(file), before),
  };
}

function replace(
  text: string,
  { old_string: old, new_string: next, replace_all: all = false }: z.output<typeof editInput>,
): string | undefined {
  const from = old.replaceAll('\r\n', '\n');
  if (from === '') return text === '' ? next : undefined;
  const index = text.indexOf(from);
  if (index === -1) return undefined;
  // `replace`는 새 글의 `$&` 같은 표기를 다르게 해석합니다.
  return all
    ? text.split(from).join(next)
    : text.slice(0, index) + next + text.slice(index + from.length);
}

async function readTarget(file: string): Promise<{ data?: Uint8Array; isLinked: boolean }> {
  try {
    const { nlink } = await stat(file);
    return { data: await readFile(file), isLinked: nlink > 1 };
  } catch (error) {
    const isMissing = error instanceof Error && 'code' in error && error.code === 'ENOENT';
    if (!isMissing) throw error;
    return { isLinked: false };
  }
}
