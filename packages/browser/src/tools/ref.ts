import { z } from 'zod';

export const refSchema = z
  .string()
  .regex(/^[a-z0-9]{1,20}$/i)
  .describe('browser_read 결과에 있는 ref입니다. 예: e12');
