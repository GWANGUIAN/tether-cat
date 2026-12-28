/** 두 글자 성입니다. */
const LONG_FAMILY = /^(남궁|황보|제갈|사공|선우|서문|독고|동방)(?=.)/;

/** 한글 이름을 성과 이름으로 나눕니다. 로마자 이름은 어느 쪽이 성인지 알 수 없어 나누지 않습니다. */
export function splitName(name: string): { family: string; given: string } | undefined {
  if (!/^[가-힣]+( [가-힣]+)?$/.test(name)) return undefined;
  const [first = '', second] = name.split(' ');
  if (second !== undefined) return { family: first, given: second };
  const family = LONG_FAMILY.exec(first)?.[1] ?? first.slice(0, 1);
  return { family, given: first.slice(family.length) };
}
