/** 아무 메시지도 보내지 않는 입력입니다. 실행 파일에 상태만 물을 때 씁니다. */
// eslint-disable-next-line require-yield
export async function* silence(until: Promise<void>): AsyncGenerator<never> {
  await until;
}
