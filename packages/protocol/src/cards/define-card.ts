import type { z } from 'zod';

/** 카드 한 종류의 형식과, 카드를 그릴 수 없는 곳에서 쓸 글입니다. */
export interface CardDefinition<S extends z.ZodType> {
  schema: S;
  toText: (card: z.output<S>) => string;
}

export function defineCard<S extends z.ZodType>(
  schema: S,
  toText: (card: z.output<S>) => string,
): CardDefinition<S> {
  return { schema, toText };
}

export function lines(...parts: (string | undefined)[]): string {
  return parts.filter(Boolean).join('\n');
}
