import type { PermissionMode, RoomOptions, Snapshot } from '@tethercat/protocol';
import { useState } from 'react';
import { z } from 'zod';

/** 고른 것을 저장하는 이름입니다. PC가 여러 대면 폴더와 연동이 달라 PC마다 다른 이름을 넘깁니다. */
export const NEW_CHAT_KEY = 'new-chat';

const choiceSchema = z.object({
  workspaceId: z.string().optional(),
  model: z.enum(['opus', 'sonnet', 'haiku']).optional(),
  connectorIds: z.array(z.string()).optional(),
});
/** 없는 항목은 "폴더 없이", "기본 모델"입니다. */
type SavedChoice = z.infer<typeof choiceSchema>;
export interface NewChatChoice extends SavedChoice {
  permissionMode: PermissionMode;
  connectorIds: string[];
}

function readChoice(key: string): SavedChoice {
  try {
    return choiceSchema.catch({}).parse(JSON.parse(localStorage.getItem(key) ?? '{}'));
  } catch {
    return {};
  }
}

/**
 * 새 채팅에서 고른 것입니다. 폴더, 모델, 연동은 다음 새 채팅에서도 쓰고, 권한은 모르는 사이에 넓어지지
 * 않도록 매번 폴더의 설정에서 시작합니다.
 */
export function useNewChatChoice(
  snapshot: Snapshot | undefined,
  key: string = NEW_CHAT_KEY,
): [NewChatChoice, (choice: NewChatChoice) => void] {
  const [saved, setSaved] = useState(() => readChoice(key));
  const [mode, setMode] = useState<PermissionMode>();
  const { workspaceId, model, connectorIds = [] } = saved;
  // PC에서 해제한 폴더는 고르지 않은 것으로 봅니다.
  const folder = snapshot?.workspaces.find(({ id }) => id === workspaceId);
  const choice: NewChatChoice = {
    permissionMode: mode ?? folder?.permissionMode ?? (snapshot?.pc.autoMode ? 'auto' : 'ask'),
    // 해제한 연동은 고르지 않은 것으로 봅니다.
    connectorIds: (snapshot?.connectors ?? [])
      .filter(({ id, status }) => status !== 'disconnected' && connectorIds.includes(id))
      .map(({ id }) => id),
    ...(folder && { workspaceId: folder.id }),
    ...(model !== undefined && { model }),
  };
  const change = ({ permissionMode, ...next }: NewChatChoice) => {
    localStorage.setItem(key, JSON.stringify(next));
    setSaved(next);
    if (next.workspaceId !== choice.workspaceId) setMode(undefined);
    else if (permissionMode !== choice.permissionMode) setMode(permissionMode);
  };
  return [choice, change];
}

export const toRoomOptions = ({
  workspaceId,
  model,
  permissionMode,
  connectorIds,
}: NewChatChoice): RoomOptions => ({
  permissionMode,
  connectorIds,
  ...(workspaceId !== undefined && { workspaceId }),
  ...(model !== undefined && { model }),
});
