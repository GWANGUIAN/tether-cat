import type { RoomSummary, Snapshot, Template } from '@tethercat/protocol';
import type { NewChatChoice } from '../compose/new-chat-options.js';

export interface TemplatePlan {
  /** 새 채팅에서 고른 것을 이렇게 바꿉니다. */
  choice: NewChatChoice;
  /** 이미 있는 채팅에 더 켤 연동까지 모두입니다. 켤 것이 없으면 `undefined`입니다. */
  connectorIds: string[] | undefined;
  /** 이미 있는 채팅과 다른 폴더에서 쓰는 지시이면 그 폴더의 이름입니다. */
  otherFolder: string | undefined;
}

/** 지시와 함께 쓸 폴더와 연동을 맞춥니다. 해제한 폴더와 연동은 무시합니다. */
export function planTemplate(
  { workspaceId, connectorIds }: Template,
  {
    snapshot,
    choice,
    room,
  }: { snapshot: Snapshot | undefined; choice: NewChatChoice; room: RoomSummary | undefined },
): TemplatePlan {
  const wanted = (snapshot?.connectors ?? [])
    .filter(({ id, status }) => status !== 'disconnected' && connectorIds.includes(id))
    .map(({ id }) => id);
  const folder = snapshot?.workspaces.find(({ id }) => id === workspaceId);
  const merge = (ids: readonly string[]) => [...new Set([...ids, ...wanted])];
  const merged = room && merge(room.connectorIds);
  return {
    choice: {
      ...choice,
      connectorIds: merge(choice.connectorIds),
      ...(folder && { workspaceId: folder.id }),
    },
    connectorIds: merged && merged.length > room.connectorIds.length ? merged : undefined,
    otherFolder: folder && folder.id !== room?.workspaceId ? folder.name : undefined,
  };
}
