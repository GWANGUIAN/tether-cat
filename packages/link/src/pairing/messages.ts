import { deviceIdSchema, protocolVersionSchema } from '@tethercat/protocol';
import { z } from 'zod';
import { hexBytes } from '../bytes.js';

/** 연결 과정에서만 쓰는 메시지입니다. 모두 Noise로 암호화해 보냅니다. */

const nameSchema = z.string().min(1).max(100);

/** PC의 두 번째 핸드셰이크 메시지 */
export const pcHelloSchema = z.object({
  protocolVersion: protocolVersionSchema,
  name: nameSchema,
});

/** 폰의 마지막 핸드셰이크 메시지 */
export const phoneHelloSchema = z.object({
  protocolVersion: protocolVersionSchema,
  deviceId: deviceIdSchema,
  name: nameSchema,
  signingPublicKey: hexBytes(32),
  code: z.string().optional(),
});

export const pairingRejectionSchema = z.enum([
  'expired',
  'used',
  'wrong_code',
  'declined',
  'version_mismatch',
]);
export type PairingRejection = z.infer<typeof pairingRejectionSchema>;

/** PC → 폰. 거부는 어느 단계에서나 올 수 있습니다. */
export const rejectedSchema = z.object({
  type: z.literal('rejected'),
  reason: pairingRejectionSchema,
});
export const commitMessageSchema = z.object({
  type: z.literal('confirm.commit'),
  commitment: hexBytes(32),
});
export const revealMessageSchema = z.object({
  type: z.literal('confirm.reveal'),
  nonce: hexBytes(32),
});
export const pairedMessageSchema = z.object({ type: z.literal('paired') });

/** 폰 → PC */
export const nonceMessageSchema = z.object({
  type: z.literal('confirm.nonce'),
  nonce: hexBytes(32),
});
export const phoneDecisionSchema = z.object({
  type: z.literal('confirm.decision'),
  matches: z.boolean(),
});
