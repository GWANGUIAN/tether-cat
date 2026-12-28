/** 로그에는 종류와 식별자만 남깁니다. 메시지 내용, 키, 원래 오류 문구는 넣지 않습니다. */
export interface LinkLogEntry {
  event: string;
  deviceId?: string;
  requestId?: string;
  requestType?: string;
  roomId?: string;
  reason?: string;
  diagnosticId?: string;
}

export type LinkLog = (entry: LinkLogEntry) => void;
