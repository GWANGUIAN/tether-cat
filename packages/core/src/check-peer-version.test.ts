import { PROTOCOL_VERSION } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { checkPeerVersion } from './check-peer-version.js';

describe('checkPeerVersion', () => {
  it('같은 버전을 받아들인다', () => {
    expect(checkPeerVersion(PROTOCOL_VERSION)).toEqual({ ok: true });
  });

  it('주 버전이 다르면 VERSION_MISMATCH를 돌려준다', () => {
    expect(checkPeerVersion('999.0')).toEqual({ ok: false, code: 'VERSION_MISMATCH' });
  });

  it.each([undefined, 1, 'latest'])('잘못된 값 %j은 INVALID_INPUT을 돌려준다', (value) => {
    expect(checkPeerVersion(value)).toEqual({ ok: false, code: 'INVALID_INPUT' });
  });
});
