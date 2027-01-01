import { roomEventSchema } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { CACHE_VERSION } from './cache-reader.js';

/** 바뀌었는지만 봅니다(FNV-1a). 보안에 쓰지 않습니다. */
const checksum = (text: string) =>
  Array.from(text, (char) => char.codePointAt(0) ?? 0).reduce(
    (hash, code) => Math.imul(hash ^ code, 16_777_619) >>> 0,
    2_166_136_261,
  );

/**
 * 이벤트나 카드의 형식을 바꾸면 실패합니다. 이전 앱이 읽지 못해 `unknown`으로 저장했을 수 있으면
 * `CACHE_VERSION`의 뒤를 새 규격 버전으로 올리고 `READABLE_VERSIONS`에서 이전 버전을 뺍니다. 그런 다음 아래
 * 값을 고칩니다.
 */
it('이벤트의 형식이 바뀌면 캐시 버전도 살펴봅니다', () => {
  const schema = z.toJSONSchema(roomEventSchema, { io: 'input', unrepresentable: 'any' });
  expect({ version: CACHE_VERSION, events: checksum(JSON.stringify(schema)) }).toEqual({
    version: '1/7.0',
    events: 2289130604,
  });
});
