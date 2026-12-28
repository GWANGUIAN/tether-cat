import { describe, expect, it } from 'vitest';
import { isCompatibleVersion, PROTOCOL_VERSION, protocolVersionSchema } from './version.js';

describe('protocolVersionSchema', () => {
  it('현재 버전을 받는다', () => {
    expect(protocolVersionSchema.parse(PROTOCOL_VERSION)).toBe(PROTOCOL_VERSION);
  });

  it.each(['', '1', '1.0.0', 'v1.0', '1.0\n', 1, null])('형식이 다른 값 %j은 거부한다', (value) => {
    expect(protocolVersionSchema.safeParse(value).success).toBe(false);
  });
});

describe('isCompatibleVersion', () => {
  it('주 버전이 같으면 호환된다', () => {
    expect(isCompatibleVersion('1.0', '1.9')).toBe(true);
  });

  it('주 버전이 다르면 호환되지 않는다', () => {
    expect(isCompatibleVersion('1.0', '10.0')).toBe(false);
  });
});
