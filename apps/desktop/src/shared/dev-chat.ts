import { roomStatusSchema, uuidSchema } from '@tethercat/protocol';
import { z } from 'zod';

/** 엔진을 확인하는 개발용 화면의 요청입니다. 설치한 앱에서는 거부합니다. */
export const devChatRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('read') }),
  z.strictObject({ action: z.literal('create'), workspaceId: uuidSchema.optional() }),
  z.strictObject({
    action: z.literal('send'),
    roomId: uuidSchema,
    text: z.string().min(1).max(10_000),
    delivery: z.enum(['next', 'now']),
  }),
  z.strictObject({ action: z.literal('interrupt'), roomId: uuidSchema }),
  z.strictObject({
    action: z.literal('rename'),
    roomId: uuidSchema,
    title: z.string().trim().min(1).max(60),
  }),
]);
export type DevChatRequest = z.infer<typeof devChatRequestSchema>;

/** 모든 요청은 처리한 뒤의 전체 상태로 답합니다. */
export const devChatViewSchema = z.object({
  rooms: z.array(
    z.object({
      id: uuidSchema,
      title: z.string(),
      status: roomStatusSchema,
      lines: z.array(
        z.object({ id: z.string(), kind: z.enum(['user', 'assistant', 'run']), text: z.string() }),
      ),
      /** 아직 완성되지 않은 답변입니다. */
      partial: z.string(),
    }),
  ),
});
export type DevChatView = z.infer<typeof devChatViewSchema>;
