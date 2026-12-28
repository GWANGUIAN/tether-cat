/** `crypto.subtle`이 없는 환경을 재현합니다. 브라우저 테스트를 시작할 때 실행합니다. */
const crypto: unknown = Reflect.get(globalThis, 'crypto');
if (typeof crypto !== 'object' || crypto === null) throw new Error('crypto가 없습니다.');
Object.defineProperty(crypto, 'subtle', { value: undefined });
if ('subtle' in crypto && crypto.subtle !== undefined) {
  throw new Error('crypto.subtle을 없애지 못했습니다.');
}
