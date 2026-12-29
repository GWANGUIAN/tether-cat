import { z } from 'zod';
import { uuidSchema } from '../ids.js';

/** 폰과 PC가 주고받을 수 있는 파일 하나의 크기입니다. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** 메시지 하나에 첨부할 수 있는 파일 수입니다. */
export const MAX_ATTACHMENTS = 10;

export const fileRefSchema = z.object({
  name: z.string().min(1),
  blobId: uuidSchema,
  size: z.int().nonnegative(),
  mime: z.string().min(1),
});
export type FileRef = z.infer<typeof fileRefSchema>;
