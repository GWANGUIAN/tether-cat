import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { deleteSession } from '@anthropic-ai/claude-agent-sdk';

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
