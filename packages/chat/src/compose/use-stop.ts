import type { SyncClient } from '@tethercat/client';
import type { RoomState } from '@tethercat/protocol';
import { useState } from 'react';

/** 누른 즉시 "중단하는 중"으로 바꾸고, 그 실행이 끝날 때까지 유지합니다. */
export function useStop(
  client: SyncClient,
  roomId: string,
  room: RoomState,
  report: (error: unknown) => void,
): [stopping: boolean, stop: () => void] {
  const runId = Object.values(room.runs).findLast(({ status }) => status === 'running')?.id;
  const [target, setTarget] = useState<{ runId: string | undefined }>();
  const stop = () => {
    setTarget({ runId });
    client.interrupt(roomId, runId).then(
      // 기다리던 실행은 ID가 없어 끝났는지 이벤트로 가릴 수 없습니다.
      () => runId === undefined && setTarget(undefined),
      (error: unknown) => {
        setTarget(undefined);
        report(error);
      },
    );
  };
  return [target !== undefined && target.runId === runId, stop];
}
