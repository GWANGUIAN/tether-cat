import { z } from 'zod';

export const uuidSchema = z.uuid();

export const deviceIdSchema = uuidSchema;
export type DeviceId = z.infer<typeof deviceIdSchema>;

/** Unix 밀리초입니다. */
export const timestampSchema = z.int().nonnegative();

/** 방 안에서 1부터 1씩 늘어나는 순번입니다. 0은 아직 이벤트가 없다는 뜻입니다. */
export const seqSchema = z.int().positive();
export const cursorSchema = z.int().nonnegative();

export const bytesSchema = z.custom<Uint8Array>((value) => value instanceof Uint8Array);
