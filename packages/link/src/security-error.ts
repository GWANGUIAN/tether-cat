export type SecurityFailure =
  /** 복호화나 인증에 실패함: 변조, 잘못된 키 */
  | 'authentication_failed'
  /** 번호가 건너뜀: 유실, 순서 변경 */
  | 'out_of_order'
  /** 정해진 형식이 아님 */
  | 'malformed'
  | 'too_large'
  /** 상대가 이 연결을 더 쓰지 않음 */
  | 'reset';

/** 연결을 더 믿을 수 없어 끝내야 하는 오류입니다. 받은 내용은 담지 않습니다. */
export class LinkSecurityError extends Error {
  override readonly name = 'LinkSecurityError';

  constructor(readonly reason: SecurityFailure) {
    super(`link: ${reason}`);
  }
}
