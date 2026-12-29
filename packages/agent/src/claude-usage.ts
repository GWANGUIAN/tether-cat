import { query } from '@anthropic-ai/claude-agent-sdk';
import type { UsageLimit } from '@tethercat/protocol';
import { z } from 'zod';
import type { ClaudeRuntime } from './claude-cli.js';
import { baseOptions } from './runner/base-options.js';
import { silence } from './silence.js';

const TIMEOUT_MS = 20_000;
/** 화면을 열 때마다 프로세스를 새로 띄우지 않습니다. */
const FRESH_MS = 60_000;

/**
 * Claude 구독의 사용 한도를 읽습니다. 공식 실행 파일에 묻기만 하고 메시지를 보내지 않아 한도를 쓰지
 * 않습니다. SDK의 실험용 기능이라 언제든 바뀔 수 있으므로, 실패하거나 모르는 형식이면 알 수 없는
 * 한도로 보고 빼며 던지지 않습니다.
 */
export function createClaudeUsageReader(
  runtime: ClaudeRuntime,
  scratchFolder: string,
  onError: (error: unknown) => void,
): () => Promise<UsageLimit[]> {
  let last: { limits: UsageLimit[]; readAt: number } | undefined;
  let reading: Promise<UsageLimit[]> | undefined;
  const read = async () => {
    try {
      const limits = toUsageLimits(await askClaude(runtime, scratchFolder));
      if (limits.length > 0) last = { limits, readAt: Date.now() };
      return limits;
    } catch (error) {
      onError(error);
      return [];
    } finally {
      reading = undefined;
    }
  };
  return () => {
    if (last && Date.now() - last.readAt < FRESH_MS) return Promise.resolve(last.limits);
    reading ??= read();
    return reading;
  };
}

async function askClaude(runtime: ClaudeRuntime, folder: string): Promise<unknown> {
  const abortController = new AbortController();
  const stopped = Promise.withResolvers<void>();
  const session = query({
    prompt: silence(stopped.promise),
    options: {
      ...baseOptions(runtime, folder),
      tools: [],
      persistSession: false,
      abortController,
    },
  });
  const timer = setTimeout(() => abortController.abort(), TIMEOUT_MS);
  try {
    // 대화 기록을 훑는 `behaviors`는 쓰지 않습니다.
    return await session.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({
      skipBehaviors: true,
    });
  } finally {
    clearTimeout(timer);
    stopped.resolve();
    session.close();
  }
}

const windowSchema = z
  .object({
    utilization: z.number(),
    resets_at: z.iso.datetime({ offset: true }).nullish().catch(undefined),
  })
  .optional()
  .catch(undefined);
const responseSchema = z.object({
  rate_limits: z.object({ five_hour: windowSchema, seven_day: windowSchema }).nullish(),
});

export function toUsageLimits(response: unknown): UsageLimit[] {
  const limits = responseSchema.safeParse(response).data?.rate_limits;
  return (['five_hour', 'seven_day'] as const).flatMap((kind): UsageLimit[] => {
    const window = limits?.[kind];
    if (!window) return [];
    const percent = Math.round(Math.min(100, Math.max(0, window.utilization)));
    const { resets_at: resetsAt } = window;
    return [{ kind, percent, ...(resetsAt && { resetsAt: Date.parse(resetsAt) }) }];
  });
}
