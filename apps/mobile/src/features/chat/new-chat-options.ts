import type { PermissionMode, RoomOptions, Snapshot } from '@tethercat/protocol';
import { useState } from 'react';
import { z } from 'zod';

const KEY = 'new-chat';

const choiceSchema = z.object({
  workspaceId: z.string().optional(),
  model: z.enum(['opus', 'sonnet', 'haiku']).optional(),
});
/** 없는 항목은 "폴더 없이", "기본 모델"입니다. */
type SavedChoice = z.infer<typeof choiceSchema>;
export interface NewChatChoice extends SavedChoice {
  permissionMode: PermissionMode;
}

function readChoice(): SavedChoice {
  try {
    return choiceSchema.catch({}).parse(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return {};
  }
}

/**
 * 새 채팅에서 고른 것입니다. 폴더와 모델은 다음 새 채팅에서도 쓰고, 권한은 모르는 사이에 넓어지지
 * 않도록 매번 폴더의 설정에서 시작합니다.
 */
export function useNewChatChoice(
  workspaces: Snapshot['workspaces'],
): [NewChatChoice, (choice: NewChatChoice) => void] {
  const [saved, setSaved] = useState(readChoice);
  const [mode, setMode] = useState<PermissionMode>();
  const { workspaceId, model } = saved;
  // PC에서 해제한 폴더는 고르지 않은 것으로 봅니다.
  const folder = workspaces.find(({ id }) => id === workspaceId);
  const choice: NewChatChoice = {
    permissionMode: mode ?? folder?.permissionMode ?? 'ask',
    ...(folder && { workspaceId: folder.id }),
    ...(model !== undefined && { model }),
  };
  const change = ({ permissionMode, ...next }: NewChatChoice) => {
    localStorage.setItem(KEY, JSON.stringify(next));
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
}: NewChatChoice): RoomOptions => ({
  permissionMode,
  connectorIds: [],
  ...(workspaceId !== undefined && { workspaceId }),
  ...(model !== undefined && { model }),
});
