import { describe, expect, it } from 'vitest';
import { fromBase64Url, toBase64Url } from './encoding.js';
import { encryptPush } from './encrypt-push.js';

describe('웹 푸시 암호화', () => {
  it('RFC 8291의 예제와 같은 결과를 만든다', async () => {
    const senderPublic =
      'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
    const point = fromBase64Url(senderPublic);
    const jwk = {
      kty: 'EC',
      crv: 'P-256',
      x: toBase64Url(point.slice(1, 33)),
      y: toBase64Url(point.slice(33)),
    };
    const algorithm = { name: 'ECDH', namedCurve: 'P-256' };
    const keyPair = {
      publicKey: await crypto.subtle.importKey('jwk', jwk, algorithm, true, []),
      privateKey: await crypto.subtle.importKey(
        'jwk',
        { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' },
        algorithm,
        false,
        ['deriveBits'],
      ),
    };
    const encrypted = await encryptPush(
      'When I grow up, I want to be a watermelon',
      {
        p256dh:
          'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      },
      { salt: fromBase64Url('DGv6ra1nlYgDCS1FRnbzlw'), keyPair },
    );
    expect(toBase64Url(encrypted)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmY' +
        'WAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSg' +
        'Sxsj_Qulcy4a-fN',
    );
  });
});
