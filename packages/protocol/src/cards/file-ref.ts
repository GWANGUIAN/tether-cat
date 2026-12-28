import { z } from 'zod';
import { uuidSchema } from '../ids.js';

/** 폰으로 보낼 수 있는 파일 하나의 크기입니다. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

export const fileRefSchema = z.object({
  name: z.string().min(1),
  blobId: uuidSchema,
  size: z.int().nonnegative(),
  mime: z.string().min(1),
});
export type FileRef = z.infer<typeof fileRefSchema>;
