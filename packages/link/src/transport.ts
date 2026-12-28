import type { AppError } from '@tethercat/protocol';
import type { Frame } from '@tethercat/protocol/relay';

/** 중계 서버까지의 연결 하나입니다. 중계 서버 인증은 전송 수단이 마친 뒤에 넘겨줍니다. */
export interface Transport {
  /** 연결이 끊긴 뒤에 부르면 조용히 버립니다. 유실은 봉투 번호로 알아냅니다. */
  send(frame: Frame): void;
  close(): void;
}

export interface TransportHandlers {
  onFrame(frame: Frame): void;
  /**
   * 연결된 뒤 끊기면 한 번 부릅니다. `close()`를 직접 불렀을 때는 부르지 않아도 됩니다. 다시 시도해도
   * 소용없는 이유로 끊겼으면 `TransportRejectedError`를 넘깁니다.
   */
  onClose(error?: Error): void;
}

/** 연결하지 못하면 거부합니다. 다시 시도해도 소용없으면 `TransportRejectedError`를 던집니다. */
export type ConnectTransport = (handlers: TransportHandlers) => Promise<Transport>;

/** 기기 해제나 버전 문제처럼 자동으로 다시 연결하면 안 되는 거부입니다. */
export class TransportRejectedError extends Error {
  override readonly name = 'TransportRejectedError';

  constructor(readonly appError: AppError) {
    super(appError.code);
  }
}
