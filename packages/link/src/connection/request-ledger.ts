import type { Response } from '@tethercat/protocol';

export type RequestOutcome = Response['outcome'];

/**
 * 어떤 요청을 실행했는지 기록합니다. PC 앱을 다시 켜도 같은 요청을 두 번 실행하지 않도록
 * PC 앱은 DB에 저장합니다. 요청 내용은 넘기지 않으므로 비밀 값이 저장되지 않습니다.
 */
export interface RequestLedger {
  /**
   * 실행하기 전에 기록합니다. 확인과 기록은 한 번에 일어나야 합니다.
   * - `new`: 처음 받음
   * - `finished`: 이미 끝남
   * - `unfinished`: 시작한 기록만 있음. 실행 중에 앱이 꺼졌습니다.
   */
  begin(
    key: string,
  ): Promise<
    { state: 'new' } | { state: 'finished'; outcome: RequestOutcome } | { state: 'unfinished' }
  >;
  finish(key: string, outcome: RequestOutcome): Promise<void>;
}
