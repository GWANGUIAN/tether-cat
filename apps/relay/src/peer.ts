import { deviceIdSchema } from '@tethercat/protocol/relay';
import { z } from 'zod';

/** `guest`는 연결 창이 열린 동안 PC와 연결 과정만 할 수 있는, 아직 등록되지 않은 폰입니다. */
const peerRoleSchema = z.enum(['pc', 'phone', 'guest']);
export type PeerRole = z.infer<typeof peerRoleSchema>;

const pendingPeerSchema = z.object({
  state: z.literal('pending'),
  nonce: z.string(),
  relayOrigin: z.string(),
  connectedAt: z.number(),
});
export type PendingPeer = z.infer<typeof pendingPeerSchema>;

const peerSchema = z.discriminatedUnion('state', [
  pendingPeerSchema,
  z.object({ state: z.literal('ready'), deviceId: deviceIdSchema, role: peerRoleSchema }),
]);
export type Peer = z.infer<typeof peerSchema>;

/** Durable Object가 잠들었다 깨어나도 남도록 WebSocket에 함께 보관합니다. */
export function writePeer(socket: WebSocket, peer: Peer): void {
  socket.serializeAttachment(peer);
}

export function readPeer(socket: WebSocket): Peer | undefined {
  return peerSchema.safeParse(socket.deserializeAttachment()).data;
}
