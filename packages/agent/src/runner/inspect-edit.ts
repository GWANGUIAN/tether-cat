import { readFile, stat } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { diffFile, needsCare } from '@tethercat/core';
import type { Fact } from '@tethercat/protocol';
import { z } from 'zod';
import type { CallContext, InspectedCall } from './inspected-call.js';
import { t } from '../messages/index.js';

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
      title: t('runner.file-outside-working-folder'),
      preview: () => ({ facts: [] }),
      input,
    };
  }
  const path = files.relative(file);
  const before = await readTarget(file);
  const facts: Fact[] = [];
  if (before.isLinked) {
    facts.push({
      label: t('runner.warning'),
      value: t('runner.its-linked-to-file-elsewhere'),
    });
  }
  return {
    risk: 'edit',
    needsCare: before.isLinked || needsCare(path),
    title: before.data ? t('runner.edit-this-file') : t('runner.create-new-file'),
    preview: () => {
      const text = new TextDecoder().decode(before.data).replaceAll('\r\n', '\n');
      const after = apply(text);
      if (after === undefined) {
        facts.push({
          label: t('runner.warning'),
          value: t('runner.couldnt-find-part-to-change'),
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
