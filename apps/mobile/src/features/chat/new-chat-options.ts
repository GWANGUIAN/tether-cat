import type { RoomOptions, Snapshot } from '@tethercat/protocol';
import { useState } from 'react';
import { z } from 'zod';

const KEY = 'new-chat';

const choiceSchema = z.object({
  workspaceId: z.string().optional(),
  model: z.enum(['opus', 'sonnet', 'haiku']).optional(),
});
/** 없는 항목은 "폴더 없이", "기본 모델"입니다. */
export type NewChatChoice = z.infer<typeof choiceSchema>;

function readChoice(): NewChatChoice {
  try {
    return choiceSchema.catch({}).parse(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return {};
  }
}

/** 새 채팅에서 고른 폴더와 모델입니다. 마지막 선택을 다음 새 채팅에서도 씁니다. */
export function useNewChatChoice(
  workspaces: Snapshot['workspaces'],
): [NewChatChoice, (choice: NewChatChoice) => void] {
  const [saved, setSaved] = useState(readChoice);
  const { workspaceId, model } = saved;
  // PC에서 해제한 폴더는 고르지 않은 것으로 봅니다.
  const isKnown = workspaces.some(({ id }) => id === workspaceId);
  const choice: NewChatChoice = {
    ...(workspaceId !== undefined && isKnown && { workspaceId }),
    ...(model !== undefined && { model }),
  };
  const change = (next: NewChatChoice) => {
    localStorage.setItem(KEY, JSON.stringify(next));
    setSaved(next);
  };
  return [choice, change];
}

export const toRoomOptions = ({ workspaceId, model }: NewChatChoice): RoomOptions => ({
  permissionMode: 'ask',
  connectorIds: [],
  ...(workspaceId !== undefined && { workspaceId }),
  ...(model !== undefined && { model }),
});
