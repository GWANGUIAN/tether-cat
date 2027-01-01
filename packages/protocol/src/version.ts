import { z } from 'zod';

/** 폰과 PC가 연결할 때 교환하는 규격 버전입니다. 호환되지 않게 바꾸면 주 버전을 올립니다. */
export const PROTOCOL_VERSION = '7.4';

export const protocolVersionSchema = z.string().regex(/^\d+\.\d+$/);

export type ProtocolVersion = z.infer<typeof protocolVersionSchema>;

export function isCompatibleVersion(a: ProtocolVersion, b: ProtocolVersion): boolean {
  return majorOf(a) === majorOf(b);
}

/** `version`이 `minimum`에서 더한 내용을 아는 버전인지 봅니다. */
export function isAtLeastVersion(version: ProtocolVersion, minimum: ProtocolVersion): boolean {
  const difference = majorOf(version) - majorOf(minimum);
  return difference === 0 ? minorOf(version) >= minorOf(minimum) : difference > 0;
}

function majorOf(version: ProtocolVersion): number {
  return Number.parseInt(version, 10);
}

function minorOf(version: ProtocolVersion): number {
  return Number.parseInt(version.slice(version.indexOf('.') + 1), 10);
}
