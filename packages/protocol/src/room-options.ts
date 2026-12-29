import { z } from 'zod';
import { uuidSchema } from './ids.js';

export const permissionModeSchema = z.enum(['read_only', 'ask', 'auto_edit']);
export type PermissionMode = z.infer<typeof permissionModeSchema>;

export const connectorIdSchema = z.string().min(1).max(100);
export const connectorIdsSchema = z.array(connectorIdSchema);

/** 새 채팅을 시작할 때 고르는 것입니다. */
export const roomOptionsSchema = z.object({
  workspaceId: uuidSchema.optional(),
  permissionMode: permissionModeSchema,
  connectorIds: connectorIdsSchema,
  model: z.string().min(1).optional(),
});
export type RoomOptions = z.infer<typeof roomOptionsSchema>;
