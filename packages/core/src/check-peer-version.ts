import { isCompatibleVersion, PROTOCOL_VERSION, protocolVersionSchema } from '@tethercat/protocol';

export type PeerVersionResult =
  { ok: true } | { ok: false; code: 'INVALID_INPUT' | 'VERSION_MISMATCH' };

/** 연결한 상대가 보낸 규격 버전을 확인합니다. */
export function checkPeerVersion(received: unknown): PeerVersionResult {
  const parsed = protocolVersionSchema.safeParse(received);
  if (!parsed.success) return { ok: false, code: 'INVALID_INPUT' };
  if (!isCompatibleVersion(parsed.data, PROTOCOL_VERSION)) {
    return { ok: false, code: 'VERSION_MISMATCH' };
  }
  return { ok: true };
}
