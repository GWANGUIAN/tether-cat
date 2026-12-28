import type { Store } from '@tethercat/core';
import type { PcLinkHandler } from '@tethercat/link';
import {
  AppErrorException,
  createAppError,
  roomSummarySchema,
  type Snapshot,
} from '@tethercat/protocol';

export interface PhoneHandlerOptions {
  pcName: string;
  store: Store;
  isClaudeReady: () => boolean;
}

/** 폰의 요청에 답합니다. 지금은 저장된 내용을 읽는 것만 되고, 실행은 S08에서 `RoomService`에 연결합니다. */
export function createPhoneHandler({
  pcName,
  store,
  isClaudeReady,
}: PhoneHandlerOptions): PcLinkHandler {
  return {
    execute: async () => {
      throw new AppErrorException(
        createAppError('INTERNAL', '이 PC 앱에서는 아직 쓸 수 없는 기능입니다.'),
      );
    },
    snapshot: async (): Promise<Snapshot> => ({
      // 세션 ID처럼 PC에서만 쓰는 값은 빠집니다.
      rooms: store.rooms.list().map((room) => roomSummarySchema.parse(room)),
      workspaces: store.workspaces.list().map(({ id, name }) => ({ id, name })),
      connectors: [],
      pendingRequests: [],
      pc: {
        name: pcName,
        claude: isClaudeReady() ? 'ready' : 'login_required',
        browser: 'unavailable',
      },
    }),
    eventsAfter: async (roomId, afterSeq, limit) =>
      store.rooms.eventsAfter(roomId, afterSeq, limit),
    readBlob: async () => {
      throw new AppErrorException(createAppError('NOT_FOUND', '파일을 찾지 못했습니다.'));
    },
  };
}
