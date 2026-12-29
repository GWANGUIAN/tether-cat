import { z } from 'zod';
import { uuidSchema } from './ids.js';
import { connectorIdsSchema } from './room-options.js';

export const MAX_TEMPLATES = 50;

/** 자주 쓰는 지시입니다. `{장소}`처럼 적은 곳은 쓸 때마다 채웁니다. */
export const templateSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(4_000),
  workspaceId: uuidSchema.optional(),
  connectorIds: connectorIdsSchema,
});
export type Template = z.infer<typeof templateSchema>;

/** 코드나 JSON의 중괄호를 빈칸으로 보지 않게 한 줄의 짧은 이름만 찾습니다. */
const blankPattern = /\{([\p{L}\p{N}][\p{L}\p{N} _-]{0,29})\}/gu;

/** 채워야 할 빈칸의 이름입니다. 같은 이름은 한 번만 나옵니다. */
export function templateBlanks(text: string): string[] {
  return [...new Set([...text.matchAll(blankPattern)].map(([, name = '']) => name))];
}

/** 채우지 않은 빈칸은 그대로 둡니다. */
export function fillTemplate(text: string, values: Readonly<Record<string, string>>): string {
  return text.replaceAll(blankPattern, (blank, name: string) => {
    const value = Object.hasOwn(values, name) ? (values[name] ?? '').trim() : '';
    return value === '' ? blank : value;
  });
}
