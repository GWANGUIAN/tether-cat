import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { deleteSession, forkSession, getSessionMessages } from '@anthropic-ai/claude-agent-sdk';
import type { AgentFork, AgentForkOptions } from '@tethercat/core';

/** 대화 기록과 할 일 목록을 지웁니다. SDK의 `deleteSession`은 할 일 목록을 남깁니다. */
export async function deleteClaudeSession(sessionId: string, configDir: string): Promise<void> {
  // 방의 폴더 연결이 바뀌었어도 찾을 수 있게 폴더를 정하지 않습니다.
  await deleteSession(sessionId).catch((error: unknown) => {
    if (!isMissing(error)) throw error;
  });
  await rm(join(configDir, 'tasks', sessionId), { recursive: true, force: true, maxRetries: 5 });
}

const isMissing = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'SESSION_NOT_FOUND';

/**
 * 대화 기록을 답변 하나까지만 복사합니다. SDK는 복사한 메시지마다 ID를 새로 정하면서 어느 것의
 * 복사본인지는 알려 주지 않으므로, 끝에서부터 순서대로 짝을 맞춥니다.
 */
export async function forkClaudeSession({
  sessionId,
  folder: dir,
  checkpoint,
}: AgentForkOptions): Promise<AgentFork | undefined> {
  const messages = await getSessionMessages(sessionId, { dir });
  const end = messages.findIndex(({ uuid }) => uuid === checkpoint);
  if (end === -1) return undefined;
  const fork = await forkSession(sessionId, { dir, upToMessageId: checkpoint });
  const copies = (await getSessionMessages(fork.sessionId, { dir })).toReversed();
  const checkpoints = new Map<string, string>();
  for (const [index, { uuid, type }] of messages
    .slice(0, end + 1)
    .toReversed()
    .entries()) {
    const copy = copies[index];
    if (copy?.type !== type) break;
    checkpoints.set(uuid, copy.uuid);
  }
  return { sessionId: fork.sessionId, checkpoints };
}
