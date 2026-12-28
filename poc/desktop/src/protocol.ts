import { z } from 'zod';

export interface InputField {
  id: string;
  label: string;
  kind: 'email' | 'password' | 'otp' | 'text';
}
export interface InputRequest {
  type: 'input_request';
  id: string;
  host: string;
  reason: string;
  fields: InputField[];
  expiresAt: number;
}

/** 재연결할 때 다시 보내는 채팅 기록 */
export type HistoryItem =
  | { type: 'chat'; role: 'user' | 'agent'; id: string; text: string; ts: number }
  | { type: 'progress'; id: string; text: string; ts: number }
  | { type: 'screenshot'; id: string; jpegBase64: string; ts: number }
  | { type: 'task_done'; id: string; text: string; ts: number; durationMs: number; turns: number }
  | { type: 'task_error'; id: string; text: string; ts: number };

export type ServerMessage =
  | { type: 'hello_ok'; pcName: string; token?: string }
  | { type: 'hello_error'; reason: string }
  | { type: 'status'; running: boolean; history: HistoryItem[]; pendingInput: InputRequest | null }
  | { type: 'running'; running: boolean }
  | { type: 'input_closed'; id: string; reason: string }
  | InputRequest
  | HistoryItem;

export const ClientMessage = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('hello'),
    token: z.string().max(200).optional(),
    code: z.string().max(200).optional(),
    deviceName: z.string().max(100).optional(),
  }),
  z.object({ type: z.literal('chat'), id: z.string().min(1).max(100), text: z.string().trim().min(1).max(4000) }),
  z.object({
    type: z.literal('input_response'),
    id: z.string().max(100),
    values: z.record(z.string(), z.string().max(1000)).optional(),
    cancelled: z.boolean().optional(),
  }),
  z.object({ type: z.literal('cancel') }),
]);
export type ClientMessage = z.infer<typeof ClientMessage>;
