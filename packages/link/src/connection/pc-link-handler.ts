import type { Ephemeral, PhoneRequest, RoomEvent, Snapshot } from '@tethercat/protocol';

export type ExecutableRequest = Exclude<PhoneRequest, { type: 'sync.start' | 'file.read' }>;

/** PC 앱이 구현하는 부분입니다. 예상한 실패는 `AppErrorException`으로 던집니다. */
export interface PcLinkHandler {
  /** 같은 요청은 한 번만 부릅니다. 결과는 저장되므로 비밀 값을 돌려주지 않습니다. */
  execute(request: ExecutableRequest, context: { deviceId: string }): Promise<unknown>;
  snapshot(): Promise<Snapshot>;
  /** 지금 쓰고 있는 답변 전체입니다. 막 동기화한 폰에 보내 중간부터 보이지 않게 합니다. */
  currentAnswers(): Ephemeral[];
  /** `afterSeq`보다 큰 이벤트를 순번대로 `limit`개까지 돌려줍니다. */
  eventsAfter(roomId: string, afterSeq: number, limit: number): Promise<RoomEvent[]>;
  readBlob(
    blobId: string,
    offset: number,
    maxBytes: number,
  ): Promise<{ data: Uint8Array; totalSize: number; sha256: string }>;
}
