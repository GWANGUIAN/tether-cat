import { z } from 'zod';

/** 폰과 PC가 연결할 때 교환하는 규격 버전입니다. 호환되지 않게 바꾸면 주 버전을 올립니다. */
export const PROTOCOL_VERSION = '1.0';

export const protocolVersionSchema = z.string().regex(/^\d+\.\d+$/);

export type ProtocolVersion = z.infer<typeof protocolVersionSchema>;

export function isCompatibleVersion(a: ProtocolVersion, b: ProtocolVersion): boolean {
  return majorOf(a) === majorOf(b);
}

function majorOf(version: ProtocolVersion): number {
  return Number.parseInt(version, 10);
}
// CI 확인용
