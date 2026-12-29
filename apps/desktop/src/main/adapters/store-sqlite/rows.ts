import type { SQLOutputValue } from 'node:sqlite';
import { z } from 'zod';

export const flag = z.int().transform((value) => value !== 0);
export const json = z.string().transform((value): unknown => JSON.parse(value));

/** DB에서 읽은 값도 밖에서 들어온 값이므로 형식을 확인합니다. */
export function all<T>(rows: Record<string, SQLOutputValue>[], schema: z.ZodType<T>): T[] {
  return rows.map((row) => schema.parse(row));
}
