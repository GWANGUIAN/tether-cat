import type { FileRef, ReceivedRoomEvent, RoomOptions, Snapshot } from '@tethercat/protocol';

/** 폰에 저장된 이벤트의 범위입니다. 중간에 빈 번호가 없습니다. 비어 있으면 `firstSeq`가 `lastSeq + 1`입니다. */
export interface RoomRange {
  roomId: string;
  firstSeq: number;
  /** 폰이 받은 마지막 순번입니다. 다시 연결하면 이 다음부터 받습니다. */
  lastSeq: number;
}

export interface CacheChanges {
  snapshot?: Snapshot;
  /** `events`를 더하고, `range`를 벗어난 이벤트는 지웁니다. */
  rooms: readonly { range: RoomRange; events: readonly ReceivedRoomEvent[] }[];
  /**
   * 이벤트와 읽은 위치를 함께 지웁니다. 보관한 파일은 어느 방의 것인지 모르므로, 하나라도 지우면 남은
   * 이벤트에 없는 파일을 모두 지웁니다. 다른 방에서 다시 필요하면 PC에서 받습니다.
   */
  removedRooms: readonly string[];
}

/** 아직 PC가 받지 않은 메시지입니다. */
export interface StoredMessage {
  /** 요청 ID입니다. 다시 보낼 때도 같은 값을 써서 PC가 한 번만 실행하게 합니다. */
  id: string;
  roomId: string;
  text: string;
  delivery: 'next' | 'now';
  createdAt: number;
  /** PC에 아직 없는 방입니다. 메시지를 보내기 전에 이 설정으로 만듭니다. */
  newRoom?: RoomOptions;
  attachments?: FileRef[];
}

/** 첨부한 파일의 내용입니다. PC가 메시지를 받을 때까지 보관합니다. */
export interface UploadFile {
  blobId: string;
  bytes: Uint8Array;
}

/** 화면 위쪽에 걸친 항목의 순번과, 화면 위쪽에서 그 항목까지의 거리(px)입니다. */
export interface ReadingPosition {
  seq: number;
  offset: number;
}

/** 폰에서 방을 어디까지 보았는지입니다. */
export interface StoredView {
  roomId: string;
  readSeq: number;
  /** 맨 아래가 아닌 곳을 읽다가 나갔을 때만 있습니다. */
  position?: ReadingPosition;
}

/**
 * 폰의 저장소입니다. 함수 하나가 트랜잭션 하나이며, 모두 저장되거나 하나도 저장되지 않아야 합니다.
 *
 * 읽은 값은 형식이 바뀌었거나 손상됐을 수 있어 `unknown`으로 돌려주고 `SyncClient`가 확인합니다.
 * 구현은 `describeLocalStore` 규격을 통과해야 합니다.
 */
export interface LocalStore {
  /** 저장한 적이 없는 값은 `undefined`입니다. */
  readCache(): Promise<{ version: unknown; snapshot: unknown; ranges: unknown[] }>;
  saveCache(changes: CacheChanges): Promise<void>;
  /** `beforeSeq`보다 앞의 이벤트를 `limit`개까지, 순번대로 돌려줍니다. */
  readEvents(roomId: string, beforeSeq: number, limit: number): Promise<unknown[]>;
  /** 캐시를 비우고 형식 버전을 적습니다. 미전송함, 작성 중인 글, 읽은 위치는 지우지 않습니다. */
  resetCache(version: string): Promise<void>;

  /** 저장한 순서대로 돌려줍니다. */
  readOutbox(): Promise<unknown[]>;
  /** 같은 ID가 있으면 지우고 맨 뒤에 다시 넣습니다. `files`도 함께 저장합니다. */
  saveOutbox(message: StoredMessage, files?: readonly UploadFile[]): Promise<void>;
  /** 다른 메시지가 쓰지 않는 첨부 파일도 함께 지웁니다. */
  deleteOutbox(id: string): Promise<void>;
  readUpload(blobId: string): Promise<Uint8Array | undefined>;

  readViews(): Promise<unknown[]>;
  saveView(view: StoredView): Promise<void>;

  readDraft(roomId: string): Promise<unknown>;
  /** 빈 글이면 지웁니다. */
  saveDraft(roomId: string, text: string): Promise<void>;

  readBlob(blobId: string): Promise<Uint8Array | undefined>;
  /** 모두 합쳐 `maxTotalBytes`를 넘으면 오래전에 읽은 것부터 지웁니다. */
  saveBlob(blobId: string, bytes: Uint8Array, maxTotalBytes: number): Promise<void>;

  /** 연결이 해제됐을 때 모든 내용을 지웁니다. */
  deleteAll(): Promise<void>;
}
